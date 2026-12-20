/**
 * rdp-node — NAPI bridge to FreeRDP 3.x for PolarisTerm (HarmonyOS PC).
 *
 * One module object; each connect() spawns a FreeRDP client (freerdp_client_*),
 * renders into the GDI primary buffer (BGRA32) and pushes damaged frames to
 * JS through a threadsafe function. Input is sent back via the exported
 * sendMouse/sendKey/sendUnicodeText.
 *
 * Events pushed to JS callback(event) — event is an object:
 *   { type: 'connected', width, height }
 *   { type: 'bitmap', x, y, width, height, bgra: ArrayBuffer }  (H×W*4 bytes, row stride = W*4)
 *   { type: 'resize', width, height }
 *   { type: 'disconnected', reason }
 *   { type: 'error', message }
 *
 * Build: see CMakeLists.txt (OHOS NDK clang, links ../build-ohos-so libs).
 */
#define NAPI_VERSION 8
#include <node_api.h>
#include "napi_fwd.h"

#include <freerdp/freerdp.h>
#include <freerdp/client.h>
#include <freerdp/gdi/gdi.h>
#include <freerdp/input.h>
#include <winpr/assert.h>
#include <winpr/wtypes.h>
#include <winpr/synch.h>

#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <time.h>
#include <pthread.h>
#include <sys/socket.h>
#include <netdb.h>

/* ---------------------------------------------------------------- context */

typedef struct
{
	rdpClientContext* client;
	napi_threadsafe_function tsfn;
	int closing;
} RdpSession;

static freerdp* g_instance = NULL;
static volatile int g_connect_ok = 0;
static volatile int g_connect_done = 0;

static void set_pending(RdpSession* s, const char* type, int x, int y, int w, int h,
                        const void* data, size_t dataLen, const char* text);

/* OHOS has no stderr; write trace to the app sandbox (bypasses TSFN which
 * crashes when called from the connect thread - dlsym'd napi fn ptr from a
 * non-JS thread may be the issue) */
static void trace(const char* msg)
{
	FILE* fp = fopen(getenv("RDP_TRACE") ? getenv("RDP_TRACE") : "/data/storage/el2/base/cache/rdp-trace.log", "a");
	if (fp) {
		fprintf(fp, "[%ld] %s\n", (long)time(NULL), msg);
		fclose(fp);
	}
	set_pending(NULL, "trace", 0, 0, 0, 0, NULL, 0, msg);
}

/* pthread_create 全局拦截（第10层终极修复）：rdpsnd/drdynvc 等通道自建线程
 * 仍是 musl 默认 128KB 栈——守卫页崩点漂移的残余源。经 RTLD_GLOBAL 预载后
 * freerdp 内部线程创建统一走此包装（默认 8MB）。 */
#pragma weak pthread_create
extern int __real_pthread_create(pthread_t*, const pthread_attr_t*, void* (*)(void*), void*);
int pthread_create(pthread_t *t, const pthread_attr_t *a, void *(*f)(void*), void *arg)
{
	static __thread int guard = 0;
	if (guard) { /* 自身 dlsym 递归保护——直接透传（极少路径） */ }
	static int (*real_fn)(pthread_t*, const pthread_attr_t*, void* (*)(void*), void*) = NULL;
	if (!real_fn)
	{
		guard = 1;
		real_fn = (int (*)(pthread_t*, const pthread_attr_t*, void* (*)(void*), void*))
			dlsym(RTLD_NEXT, "pthread_create");
		guard = 0;
	}
	if (!real_fn) return -1;
	pthread_attr_t big;
	pthread_attr_t *ap = (pthread_attr_t*)a;
	size_t st = 0;
	if (a && pthread_attr_getstacksize(a, &st) == 0 && st >= 4*1024*1024)
		return real_fn(t, ap, f, arg);   /* 调用方已给足栈，透传 */
	pthread_attr_init(&big);
	pthread_attr_setstacksize(&big, 8 * 1024 * 1024);
	int rc = real_fn(t, &big, f, arg);
	pthread_attr_destroy(&big);
	return rc;
}

/* wLog TRACE → 沙箱文件（协议级排障；默认 TRACE，稳定后可降） */
__attribute__((constructor)) static void rdp_wlog_init(void)
{
	setenv("WLOG_APPENDER", "FILE", 1);
	setenv("WLOG_LEVEL", getenv("RDP_WLOG") ? getenv("RDP_WLOG") : "TRACE", 1);
	setenv("WLOG_FILEAPPENDER_OUTPUT_FILE_PATH", "/data/storage/el2/base/cache", 1);
	setenv("WLOG_FILEAPPENDER_OUTPUT_FILE_NAME", "rdp-wlog.log", 1);
}

static void* connect_thread(void* arg)
{
	(void)arg;
	trace("conn: entering thread");
	/* DNS resolve first - isolate network vs crypto */
	struct addrinfo hints, *res;
	memset(&hints, 0, sizeof(hints));
	hints.ai_family = AF_INET;
	hints.ai_socktype = SOCK_STREAM;
	const char* hostname = freerdp_settings_get_string(g_instance->context->settings, FreeRDP_ServerHostname);
	char tmsg[256];
	snprintf(tmsg, sizeof(tmsg), "conn: resolving %s", hostname ? hostname : "?");
	trace(tmsg);
	int rc_ai = getaddrinfo(hostname, NULL, &hints, &res);
	if (rc_ai != 0) {
		snprintf(tmsg, sizeof(tmsg), "conn: DNS failed (%d)", rc_ai);
		trace(tmsg);
		set_pending(NULL, "error", 0, 0, 0, 0, NULL, 0, tmsg);
		return NULL;
	}
	freeaddrinfo(res);
	trace("conn: DNS ok, calling freerdp_connect");
	BOOL ok = freerdp_connect(g_instance);
	g_connect_ok = (ok == TRUE);
	g_connect_done = 1;
	trace(ok ? "conn: freerdp_connect OK" : "conn: freerdp_connect FAILED");
	if (!ok)
	{
		UINT32 err = freerdp_get_last_error(g_instance->context);
		char msg[128];
		snprintf(msg, sizeof(msg), "connect failed: 0x%08x", (unsigned)err);
		trace(msg);
		set_pending(NULL, "error", 0, 0, 0, 0, NULL, 0, msg);
	}
	else
	{
		trace("conn: entering event loop");
		int loopN = 0;
		/* run the event loop until disconnect */
		while (freerdp_shall_disconnect_context(g_instance->context) == FALSE)
		{
			HANDLE handles[64];
			DWORD ncount = freerdp_get_event_handles(g_instance->context, handles, 64);
			{
				char hm[64]; snprintf(hm, sizeof(hm), "conn: get_handles n=%lu", (unsigned long)ncount);
				trace(hm);
			}
			if (ncount == 0 || ncount > 64)
				break;
			DWORD wrc = WaitForMultipleObjects(ncount, handles, FALSE, 100);
			if (wrc == WAIT_FAILED)
			{
				trace("conn: WAIT_FAILED");
				break;
			}
			if (!freerdp_check_event_handles(g_instance->context))
			{
				trace("conn: check_event_handles FALSE");
				break;
			}
			if (loopN < 5 || loopN % 100 == 0) { char lm[48]; snprintf(lm, sizeof(lm), "conn: loop#%d ok", loopN); trace(lm); }
			loopN++;
		}
		set_pending(NULL, "disconnected", 0, 0, 0, 0, NULL, 0, NULL);
	}
	return NULL;
}

static void emit(RdpSession* s, const char* type, int x, int y, int w, int h,
                 const void* data, size_t dataLen, const char* text)
{
	if (!s || !s->tsfn || s->closing)
		return;
	napi_status st = napi_call_threadsafe_function(s->tsfn, NULL, napi_tsfn_nonblocking);
	(void)st; /* dropped frame on full queue is acceptable */
	/* payload assembly happens in the JS-thread callback via the session's
	 * pending-event ring below */
}

/* The TSFN trampoline only signals "an event happened"; the JS thread reads
 * the pending ring (single-slot here, latest-wins for bitmaps) and builds the
 * JS object. This avoids marshalling per-frame mallocs in C. */
typedef struct
{
	char type[16];
	int x, y, w, h;
	unsigned char* bgra;   /* malloc'd copy, owned by the slot */
	size_t bgraLen;
	char text[256];
	int hasText;
} PendingEvent;

static PendingEvent g_pending;              /* latest event (per-session in v2) */
static volatile unsigned g_pendingSeq = 0;  /* 事件序号：JS 轮询判新 */
static pthread_mutex_t g_pendingLock = PTHREAD_MUTEX_INITIALIZER;
static void set_pending(RdpSession* s, const char* type, int x, int y, int w, int h,
                        const void* data, size_t dataLen, const char* text)
{
	pthread_mutex_lock(&g_pendingLock);
	free(g_pending.bgra);
	memset(&g_pending, 0, sizeof(g_pending));
	snprintf(g_pending.type, sizeof(g_pending.type), "%s", type);
	g_pending.x = x; g_pending.y = y; g_pending.w = w; g_pending.h = h;
	if (data && dataLen)
	{
		g_pending.bgra = malloc(dataLen);
		if (g_pending.bgra)
		{
			memcpy(g_pending.bgra, data, dataLen);
			g_pending.bgraLen = dataLen;
		}
	}
	if (text)
	{
		snprintf(g_pending.text, sizeof(g_pending.text), "%s", text);
		g_pending.hasText = 1;
	}
	g_pendingSeq++;
	pthread_mutex_unlock(&g_pendingLock);
	/* 跨线程 emit 已移除（2026-10-20 根因修复）：从 connect 线程调 dlsym 的
	 * napi_call_threadsafe_function 在本运行时必崩——事件改由 JS 线程 poll_fn 拉取 */
}

/* ------------------------------------------------------------ freerdp glue */

/* FreeRDP3 客户端框架入口（2026-10-20 终层）：freerdp_client_context_new 需要
 * 入口表（上一轮 FAILED 实为传错类型——传了 rdpContext** 而非 ENTRY_POINTS*）。
 * 框架在 context_new 时创建通道管理器——事件循环依赖它。 */
static int rd_client_start(rdpContext* context) { (void)context; return 0; }
static int rd_client_stop(rdpContext* context) { (void)context; return 0; }

static BOOL rd_end_paint(rdpContext* ctx);   /* 前向声明（定义在文件后部） */

/* 无控制台环境的安全回调（默认 client_cli_* 走 stdin/stderr 提示——嵌入式环境嫌疑崩点） */
static BOOL rd_verify_cert_ex(freerdp* instance, const char* host, UINT16 port,
                              const char* common_name, const char* subject, const char* issuer,
                              DWORD* failure, UINT32 flags)
{
	(void)instance; (void)host; (void)port; (void)common_name; (void)subject;
	(void)issuer; (void)failure; (void)flags;
	trace("cb: verify_cert_ex -> TRUE");
	return TRUE;
}
static BOOL rd_verify_changed_ex(freerdp* instance, const char* host, UINT16 port,
                                 const char* common_name, const char* subject, const char* issuer,
                                 DWORD* failure, UINT32 flags)
{
	(void)instance; (void)host; (void)port; (void)common_name; (void)subject;
	(void)issuer; (void)failure; (void)flags;
	trace("cb: verify_changed_ex -> TRUE");
	return TRUE;
}
static DWORD rd_auth_ex(freerdp* instance, char** username, char** password, char** domain,
                        BOOL gateway)
{
	(void)instance; (void)username; (void)password; (void)domain; (void)gateway;
	trace("cb: auth_ex (settings 已带凭据，返回 0=继续)");
	return 0;
}
static BOOL rd_load_channels(freerdp* instance)
{
	trace("lc: enter");
	BOOL ok = freerdp_client_load_channels(instance);
	trace(ok ? "lc: ok" : "lc: FALSE");
	return ok;
}

static BOOL rd_pre_connect(freerdp* instance)
{
	trace("preconn: enter");
	/* update 在 PreConnect 时必然就绪——兜底挂 EndPaint */
	if (instance->context && instance->context->update && !instance->context->update->EndPaint)
		instance->context->update->EndPaint = rd_end_paint;
	if (!gdi_init(instance, PIXEL_FORMAT_BGRA32))
	{
		trace("preconn: gdi_init FAILED");
		return FALSE;
	}
	trace("preconn: gdi ok");
	return TRUE;
}

static BOOL rd_post_connect_raw(freerdp* instance)
{
	rdpContext* ctx = instance->context;
	rdpGdi* gdi = ctx->gdi;
	set_pending(NULL, "connected", 0, 0, gdi->width, gdi->height, NULL, 0, NULL);
	return TRUE;
}

/* EndPaint: gdi->invalid holds the dirty region after all updates */
static BOOL rd_end_paint(rdpContext* ctx)
{
	trace("ep: enter");
	rdpGdi* gdi = ctx->gdi;
	if (!gdi || !gdi->primary || !gdi->primary->hdc || !gdi->primary->hdc->hwnd ||
	    !gdi->primary->hdc->hwnd->invalid)
		return TRUE;
	HGDI_RGN inv = gdi->primary->hdc->hwnd->invalid;
	INT32 x = inv->x, y = inv->y;
	INT32 w = inv->w, h = inv->h;
	if (w <= 0 || h <= 0)
		return TRUE;
	if (x < 0) x = 0;
	if (y < 0) y = 0;
	if (x + w > gdi->width)  w = gdi->width - x;
	if (y + h > gdi->height) h = gdi->height - y;
	if (w <= 0 || h <= 0)
		return TRUE;
	const size_t rowBytes = (size_t)w * 4;
	unsigned char* copy = malloc(rowBytes * h);
	if (!copy)
		return TRUE;
	const unsigned char* src = (const unsigned char*)gdi->primary_buffer;
	const UINT32 stride = gdi->stride > 0 ? (UINT32)gdi->stride : (UINT32)gdi->width * 4;
	for (INT32 r = 0; r < h; r++)
		memcpy(copy + rowBytes * r, src + (size_t)(y + r) * stride + (size_t)x * 4, rowBytes);
	set_pending(NULL, "bitmap", x, y, w, h, copy, rowBytes * h, NULL);
	free(copy);
	return TRUE;
}

static int rd_client_new(freerdp* instance, rdpContext* ctx)
{
	(void)instance;
	trace("cnew: enter");
	instance->PreConnect = rd_pre_connect;
	instance->PostConnect = rd_post_connect_raw;
	instance->LoadChannels = rd_load_channels;               /* 包装：trace 定位 LoadChannels 内崩点 */
	instance->VerifyCertificateEx = rd_verify_cert_ex;        /* 无控制台安全回调 */
	instance->VerifyChangedCertificateEx = rd_verify_changed_ex;
	instance->AuthenticateEx = rd_auth_ex;
	/* update 可能尚未分配（context_new_ex 时序）——NULL 守卫，延后到 PreConnect 再挂 */
	if (ctx->update)
	{
		ctx->update->EndPaint = rd_end_paint;
		trace("cnew: endpaint hooked now");
	}
	else
		trace("cnew: update NULL, defer");
	return TRUE;   /* BOOL 语义：原作者返回 0(=FALSE) 会让 context_new 中止——老坑 2026-10-20 */
}

static void rd_client_free(freerdp* instance, rdpContext* ctx)
{
	(void)instance; (void)ctx;
}

/* ------------------------------------------------------------- TSFN plumbing */

typedef struct
{
	napi_async_work work;
	napi_deferred deferred;
} CloseArgs;

static void tsfn_js(napi_env env, napi_value jsCallback, void* context, void* data)
{
	(void)context; (void)data;
	/* snapshot + clear the pending slot */
	PendingEvent ev = g_pending;
	free(g_pending.bgra);
	memset(&g_pending, 0, sizeof(g_pending));
	if (!ev.type[0])
		return;

	napi_value obj, typeStr;
	napi_create_string_utf8(env, ev.type, NAPI_AUTO_LENGTH, &typeStr);
	napi_create_object(env, &obj);
	napi_set_named_property(env, obj, "type", typeStr);
	napi_value n;
	napi_create_int32(env, ev.x, &n); napi_set_named_property(env, obj, "x", n);
	napi_create_int32(env, ev.y, &n); napi_set_named_property(env, obj, "y", n);
	napi_create_int32(env, ev.w, &n); napi_set_named_property(env, obj, "width", n);
	napi_create_int32(env, ev.h, &n); napi_set_named_property(env, obj, "height", n);
	if (ev.bgra && ev.bgraLen)
	{
		void* abdata = NULL;
		napi_value ab;
		napi_create_arraybuffer(env, ev.bgraLen, &abdata, &ab);
		if (abdata) memcpy(abdata, ev.bgra, ev.bgraLen);
		napi_set_named_property(env, obj, "bgra", ab);
	}
	if (ev.hasText)
	{
		napi_value t;
		napi_create_string_utf8(env, ev.text, NAPI_AUTO_LENGTH, &t);
		napi_set_named_property(env, obj, "message", t);
	}
	free(ev.bgra);
	napi_value undef;
	napi_get_undefined(env, &undef);
	napi_call_function(env, jsCallback, jsCallback, 1, &obj, &undef);
}

static void tsfn_final(napi_env env, void* data, void* hint)
{
	(void)env; (void)data; (void)hint;
}

/* --------------------------------------------------------------- exports */

static RdpSession g_session;   /* v1: single session per module instance */

static void trace(const char* msg);

/* 纯 C 自测入口：不依赖 napi——可从命令行/独立进程调用验证 freerdp 框架
 * 导出为符号，dlsym 可取 */
__attribute__((visibility("default"))) int rdp_selftest_c(void)
{
	trace("selftest: begin");
	static RDP_CLIENT_ENTRY_POINTS ent;
	memset(&ent, 0, sizeof(ent));
	ent.Size = sizeof(ent);
	ent.Version = RDP_CLIENT_INTERFACE_VERSION;
	ent.ClientNew = rd_client_new;
	ent.ClientFree = rd_client_free;
	ent.ClientStart = rd_client_start;
	ent.ClientStop = rd_client_stop;
	trace("selftest: calling freerdp_client_context_new");
	rdpContext* ctx = freerdp_client_context_new(&ent);
	trace(ctx ? "selftest: context OK" : "selftest: context NULL");
	if (!ctx) return -1;
	trace("selftest: calling freerdp_client_context_free");
	freerdp_client_context_free(ctx);
	trace("selftest: done PASS");
	return 0;
}

/* napi 包装的自测入口——JS 线程安全调用（不走 connect 线程） */
static napi_value selftest_fn(napi_env env, napi_callback_info info)
{
	(void)info;
	int rc = rdp_selftest_c();
	napi_value out;
	napi_create_int32(env, rc, &out);
	return out;
}

static napi_value connect_fn(napi_env env, napi_callback_info info)
{
	trace("connect_fn: entered");
	size_t argc = 2;
	napi_value args[2];
	napi_get_cb_info(env, info, &argc, args, NULL, NULL);
	if (argc < 2)
	{
		napi_throw_type_error(env, NULL, "connect(options, onEvent)");
		return NULL;
	}

	char host[256] = { 0 }, user[128] = { 0 }, pass[256] = { 0 }, domain[64] = { 0 };
	int32_t port = 3389;
	napi_value v;
	if (napi_get_named_property(env, args[0], "host", &v) == napi_ok && v)
	{ size_t L = 0; napi_get_value_string_utf8(env, v, host, sizeof(host), &L); }
	if (napi_get_named_property(env, args[0], "port", &v) == napi_ok && v)
		napi_get_value_int32(env, v, &port);
	if (napi_get_named_property(env, args[0], "username", &v) == napi_ok && v)
	{ size_t L = 0; napi_get_value_string_utf8(env, v, user, sizeof(user), &L); }
	if (napi_get_named_property(env, args[0], "password", &v) == napi_ok && v)
	{ size_t L = 0; napi_get_value_string_utf8(env, v, pass, sizeof(pass), &L); }
	if (napi_get_named_property(env, args[0], "domain", &v) == napi_ok && v)
	{ size_t L = 0; napi_get_value_string_utf8(env, v, domain, sizeof(domain), &L); }

	if (!host[0])
	{
		napi_throw_type_error(env, NULL, "host required");
		return NULL;
	}

	/* TSFN 全删（2026-10-20 第8层）：该运行时上 napi_create_threadsafe_function 内部
	 * 分配疑似堆损坏源（两次崩点漂移实证），且轮询化后已是死代码 */
	trace("cf: pre-tsfn(removed)");
	(void)args;

	/* Direct freerdp instance path (bypasses freerdp_client_context_new
	 * which fails on OHOS for reasons deep in its init chain). This is the
	 * classic embedder API: freerdp_new + set callbacks + thread connect. */
	trace("cf: post-tsfn");
	freerdp* instance = NULL;   /* client 路径在下方创建 */
	/* FreeRDP3 正规客户端路径：context_new(入口表) 自建 instance+通道管理器 */
	static RDP_CLIENT_ENTRY_POINTS g_client_entry;
	if (g_client_entry.Size == 0)
	{
		memset(&g_client_entry, 0, sizeof(g_client_entry));
		g_client_entry.Size = sizeof(g_client_entry);
		g_client_entry.Version = RDP_CLIENT_INTERFACE_VERSION;
		g_client_entry.ContextSize = 0;
		g_client_entry.ClientNew = rd_client_new;
		g_client_entry.ClientFree = rd_client_free;
		g_client_entry.ClientStart = rd_client_start;
		g_client_entry.ClientStop = rd_client_stop;
	}
	rdpContext* cctx = freerdp_client_context_new(&g_client_entry);
	if (!cctx)
	{
		trace("cf: client_context_new FAILED");
		napi_throw_error(env, NULL, "client context init failed");
		return NULL;
	}
	trace("cf: client-context-new-ok");
	instance = cctx->instance;
	g_instance = instance;

	rdpContext* ctx = instance->context;
	rdpSettings* settings = ctx->settings;
	freerdp_settings_set_string(settings, FreeRDP_ServerHostname, host);
	freerdp_settings_set_uint32(settings, FreeRDP_ServerPort, (UINT32)port);
	if (user[0]) freerdp_settings_set_string(settings, FreeRDP_Username, user);
	if (pass[0]) freerdp_settings_set_string(settings, FreeRDP_Password, pass);
	if (domain[0]) freerdp_settings_set_string(settings, FreeRDP_Domain, domain);
	freerdp_settings_set_bool(settings, FreeRDP_RedirectClipboard, FALSE);
	freerdp_settings_set_bool(settings, FreeRDP_SoftwareGdi, TRUE);
	freerdp_settings_set_bool(settings, FreeRDP_IgnoreCertificate, TRUE);   /* 内网自签证书 */
	/* NLA(NTLM sealing) 在静态构建下 RC4 不可用（openssl3 legacy provider 缺失）——
	 * 走 TLS 标准 RDP 安全层；需服务器关闭"仅允许网络级身份验证" */
	freerdp_settings_set_bool(settings, FreeRDP_NlaSecurity, FALSE);
	freerdp_settings_set_bool(settings, FreeRDP_TlsSecurity, TRUE);
	freerdp_settings_set_bool(settings, FreeRDP_RdpSecurity, TRUE);
	/* 通道开关块暂时回滚（第9层二分：FONT_LIST 成功轮无此块） */


	instance->PreConnect = rd_pre_connect;
	instance->PostConnect = rd_post_connect_raw;
	ctx->update->EndPaint = rd_end_paint;

	/* connect on a background thread: freerdp_connect blocks */
	g_connect_ok = 0;
	g_connect_done = 0;
	pthread_t th;
	trace("cf: pre-pthread");
	/* musl 默认线程栈仅 128KB（glibc 8MB）——freerdp_connect 栈消耗大，
	 * 撞栈底守卫页=崩点漂移的根因（第9层实锤）。显式给 8MB。 */
	pthread_attr_t at;
	pthread_attr_init(&at);
	pthread_attr_setstacksize(&at, 8 * 1024 * 1024);
	int prc = pthread_create(&th, &at, connect_thread, NULL);
	pthread_attr_destroy(&at);
	if (prc != 0) { trace("cf: pthread_create FAILED"); return NULL; }
	pthread_detach(th);

	napi_value out;
	napi_create_int32(env, 0, &out);
	return out;
}

static freerdp* cur_instance(void)
{
	return g_instance;
}

static napi_value send_mouse_fn(napi_env env, napi_callback_info info)
{
	size_t argc = 3;
	napi_value args[3];
	napi_get_cb_info(env, info, &argc, args, NULL, NULL);
	if (argc < 3) return NULL;
	double fl = 0; int32_t x = 0, y = 0;
	napi_get_value_double(env, args[0], &fl);
	napi_get_value_int32(env, args[1], &x);
	napi_get_value_int32(env, args[2], &y);
	freerdp* inst = cur_instance();
	if (inst && inst->context && inst->context->input)
		freerdp_input_send_mouse_event(inst->context->input, (UINT16)fl, (UINT16)x, (UINT16)y);
	return NULL;
}

static napi_value send_key_fn(napi_env env, napi_callback_info info)
{
	size_t argc = 2;
	napi_value args[2];
	napi_get_cb_info(env, info, &argc, args, NULL, NULL);
	if (argc < 2) return NULL;
	bool down = true; int32_t code = 0;
	napi_get_value_bool(env, args[0], &down);
	napi_get_value_int32(env, args[1], &code);
	freerdp* inst = cur_instance();
	if (inst && inst->context && inst->context->input)
		freerdp_input_send_keyboard_event(inst->context->input,
		                                  down ? 0 : KBD_FLAGS_RELEASE,
		                                  (UINT8)code);
	return NULL;
}

static napi_value close_fn(napi_env env, napi_callback_info info)
{
	(void)info; (void)env;
	g_session.closing = 1;
	if (g_instance)
	{
		freerdp_disconnect(g_instance);
		freerdp_client_stop(g_instance->context);
		freerdp_client_context_free(g_instance->context);
		g_instance = NULL;
	}
	if (g_session.tsfn)
	{
		napi_release_threadsafe_function(g_session.tsfn, napi_tsfn_release);
		g_session.tsfn = NULL;
	}
	return NULL;
}


/* JS 线程轮询入口（2026-10-20）：poll(lastSeq) → 新事件对象或 null(无变化)。
 * 参数：number lastSeq；返回 {seq,type,x,y,w,h,text,bgra(ArrayBuffer)} */
static napi_value poll_fn(napi_env env, napi_callback_info info)
{
	size_t argc = 1;
	napi_value args[1];
	napi_get_cb_info(env, info, &argc, args, NULL, NULL);
	double lastSeq = 0;
	if (argc >= 1) napi_get_value_double(env, args[0], &lastSeq);

	pthread_mutex_lock(&g_pendingLock);
	const unsigned curSeq = g_pendingSeq;
	int isNew = curSeq != (unsigned)lastSeq;
	PendingEvent snapshot;
	memset(&snapshot, 0, sizeof(snapshot));
	if (isNew)
	{
		memcpy(snapshot.type, g_pending.type, sizeof(snapshot.type));
		snapshot.x = g_pending.x; snapshot.y = g_pending.y;
		snapshot.w = g_pending.w; snapshot.h = g_pending.h;
		snapshot.hasText = g_pending.hasText;
		memcpy(snapshot.text, g_pending.text, sizeof(snapshot.text));
		snapshot.bgraLen = g_pending.bgraLen;
		if (g_pending.bgra && g_pending.bgraLen)
		{
			snapshot.bgra = malloc(g_pending.bgraLen);
			if (snapshot.bgra) memcpy(snapshot.bgra, g_pending.bgra, g_pending.bgraLen);
		}
	}
	pthread_mutex_unlock(&g_pendingLock);

	if (!isNew) { napi_value undef; napi_get_undefined(env, &undef); return undef; }

	napi_value obj, vSeq, vType, vX, vY, vW, vH, vText, vAb, vAbLen;
	napi_create_object(env, &obj);
	napi_create_double(env, (double)curSeq, &vSeq); napi_set_named_property(env, obj, "seq", vSeq);
	napi_create_string_utf8(env, snapshot.type, NAPI_AUTO_LENGTH, &vType); napi_set_named_property(env, obj, "type", vType);
	napi_create_int32(env, snapshot.x, &vX); napi_set_named_property(env, obj, "x", vX);
	napi_create_int32(env, snapshot.y, &vY); napi_set_named_property(env, obj, "y", vY);
	napi_create_int32(env, snapshot.w, &vW); napi_set_named_property(env, obj, "w", vW);
	napi_create_int32(env, snapshot.h, &vH); napi_set_named_property(env, obj, "h", vH);
	if (snapshot.hasText) { napi_create_string_utf8(env, snapshot.text, NAPI_AUTO_LENGTH, &vText); napi_set_named_property(env, obj, "text", vText); }
	if (snapshot.bgra && snapshot.bgraLen) {
		void* abData = NULL;
		napi_create_arraybuffer(env, snapshot.bgraLen, &abData, &vAb);
		if (abData) memcpy(abData, snapshot.bgra, snapshot.bgraLen);
		napi_set_named_property(env, obj, "bgra", vAb);
		napi_create_double(env, (double)snapshot.bgraLen, &vAbLen); napi_set_named_property(env, obj, "bgraLen", vAbLen);
	}
	free(snapshot.bgra);
	return obj;
}

NAPI_MODULE_INIT()
{
	/* file trace BEFORE any napi forwarder calls - if this doesn't appear,
	 * the crash is in dlopen/module registration itself */
	{
		FILE* tf = fopen("/data/app/el2/100/base/com.developed.ohpcd.ai.terminal/cache/rdp-trace.log", "a");
		if (tf) { fprintf(tf, "[%ld] NAPI_MODULE_INIT entered\n", (long)time(NULL)); fclose(tf); }
	}
	napi_value fn;

	napi_status st1 = napi_create_function(env, "connect", NAPI_AUTO_LENGTH, connect_fn, NULL, &fn);
	napi_status st2 = napi_set_named_property(env, exports, "connect", fn);
	{
		FILE* tf = fopen("/data/app/el2/100/base/com.developed.ohpcd.ai.terminal/cache/rdp-trace.log", "a");
		if (tf) { fprintf(tf, "connect: create=%d set=%d\n", (int)st1, (int)st2); fclose(tf); }
	}
	napi_create_function(env, "sendMouse", NAPI_AUTO_LENGTH, send_mouse_fn, NULL, &fn);
	napi_set_named_property(env, exports, "sendMouse", fn);
	napi_create_function(env, "sendKey", NAPI_AUTO_LENGTH, send_key_fn, NULL, &fn);
	napi_set_named_property(env, exports, "sendKey", fn);
	napi_create_function(env, "close", NAPI_AUTO_LENGTH, close_fn, NULL, &fn);
	napi_set_named_property(env, exports, "close", fn);
	napi_create_function(env, "poll", NAPI_AUTO_LENGTH, poll_fn, NULL, &fn);
	napi_set_named_property(env, exports, "poll", fn);
	napi_create_function(env, "selftest", NAPI_AUTO_LENGTH, selftest_fn, NULL, &fn);
	napi_set_named_property(env, exports, "selftest", fn);
	return exports;
}
