/**
 * rdp_stub.c — working variant: freerdp via dlsym + whole-archive linking.
 *
 * Uses freerdp_fwd.h to resolve freerdp functions at runtime (dlsym on self)
 * instead of direct symbol references. Combined with whole-archive linking,
 * this avoids the OHOS loader PLT/GOT relocation issue (2026-10-08 bisect).
 */
#define NAPI_VERSION 8
#include <node_api.h>
#include "napi_fwd.h"
#include "freerdp_fwd.h"

#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <pthread.h>
#include <time.h>
#include <sys/socket.h>
#include <netdb.h>

static freerdp* g_inst = NULL;
static napi_threadsafe_function g_tsfn = NULL;
static volatile int g_running = 0;

typedef struct {
	char type[16];
	int x, y, w, h;
	unsigned char* bgra;
	size_t bgraLen;
	char text[256];
	int hasText;
} PendingEvent;
static PendingEvent g_ev;

static void push_event(const char* type, int x, int y, int w, int h,
                       const void* data, size_t len, const char* text)
{
	free(g_ev.bgra);
	memset(&g_ev, 0, sizeof(g_ev));
	snprintf(g_ev.type, sizeof(g_ev.type), "%s", type);
	g_ev.x = x; g_ev.y = y; g_ev.w = w; g_ev.h = h;
	if (data && len) {
		g_ev.bgra = malloc(len);
		if (g_ev.bgra) { memcpy(g_ev.bgra, data, len); g_ev.bgraLen = len; }
	}
	if (text) { snprintf(g_ev.text, sizeof(g_ev.text), "%s", text); g_ev.hasText = 1; }
	if (g_tsfn) napi_call_threadsafe_function(g_tsfn, NULL, napi_tsfn_nonblocking);
}

static BOOL rp_pre_connect(freerdp* instance)
{
	return frd_gdi_init(instance, PIXEL_FORMAT_BGRA32);
}

static BOOL rp_post_connect(freerdp* instance)
{
	rdpGdi* gdi = instance->context->gdi;
	push_event("connected", 0, 0, gdi->width, gdi->height, NULL, 0, NULL);
	return TRUE;
}

static BOOL rp_end_paint(rdpContext* ctx)
{
	rdpGdi* gdi = ctx->gdi;
	if (!gdi || !gdi->primary || !gdi->primary->hdc || !gdi->primary->hdc->hwnd ||
	    !gdi->primary->hdc->hwnd->invalid)
		return TRUE;
	HGDI_RGN inv = gdi->primary->hdc->hwnd->invalid;
	INT32 x = inv->x, y = inv->y, w = inv->w, h = inv->h;
	if (w <= 0 || h <= 0) return TRUE;
	if (x < 0) x = 0; if (y < 0) y = 0;
	if (x + w > gdi->width) w = gdi->width - x;
	if (y + h > gdi->height) h = gdi->height - y;
	if (w <= 0 || h <= 0) return TRUE;
	size_t rowBytes = (size_t)w * 4;
	unsigned char* copy = malloc(rowBytes * h);
	if (!copy) return TRUE;
	UINT32 stride = gdi->stride > 0 ? (UINT32)gdi->stride : (UINT32)gdi->width * 4;
	for (INT32 r = 0; r < h; r++)
		memcpy(copy + rowBytes * r, (unsigned char*)gdi->primary_buffer + (size_t)(y+r)*stride + (size_t)x*4, rowBytes);
	push_event("bitmap", x, y, w, h, copy, rowBytes * h, NULL);
	free(copy);
	return TRUE;
}

static void ct_trace(const char* msg)
{
	FILE* fp = fopen("/data/app/el2/100/base/com.developed.ohpcd.ai.terminal/cache/rdp-trace.log", "a");
	if (fp) { fprintf(fp, "[%ld] %s\n", (long)time(NULL), msg); fclose(fp); }
}

static void* conn_thread(void* arg)
{
	(void)arg;
	ct_trace("thread: start");
	/* DNS check */
	struct addrinfo hints, *res;
	memset(&hints, 0, sizeof(hints));
	hints.ai_family = AF_INET; hints.ai_socktype = SOCK_STREAM;
	const char* h = frd_settings_get_string(g_inst->context->settings, FreeRDP_ServerHostname);
	char tmsg[200];
	snprintf(tmsg, sizeof(tmsg), "thread: resolving %s", h ? h : "?");
	ct_trace(tmsg);
	int rc_ai = getaddrinfo(h, NULL, &hints, &res);
	if (rc_ai != 0) {
		snprintf(tmsg, sizeof(tmsg), "thread: DNS FAILED rc=%d", rc_ai);
		ct_trace(tmsg);
		push_event("error", 0, 0, 0, 0, NULL, 0, tmsg);
		g_running = 0;
		return NULL;
	}
	freeaddrinfo(res);
	ct_trace("thread: DNS ok, calling freerdp_connect");
	BOOL ok = frd_freerdp_connect(g_inst);
	ct_trace(ok ? "thread: connect OK" : "thread: connect FAILED");
	if (!ok) {
		UINT32 err = frd_freerdp_get_last_error(g_inst->context);
		char msg[128];
		snprintf(msg, sizeof(msg), "connect failed: 0x%08x", (unsigned)err);
		push_event("error", 0, 0, 0, 0, NULL, 0, msg);
		g_running = 0;
		return NULL;
	}
	while (!frd_freerdp_shall_disconnect(g_inst)) {
		HANDLE hs[64];
		DWORD n = frd_freerdp_get_event_handles(g_inst, hs, 64);
		if (n == 0) break;
		WaitForMultipleObjects(n, hs, FALSE, 100);
		frd_freerdp_check_event_handles(g_inst);
	}
	push_event("disconnected", 0, 0, 0, 0, NULL, 0, NULL);
	g_running = 0;
	return NULL;
}

static void tsfn_js(napi_env env, napi_value jsCallback, void* context, void* data)
{
	(void)context; (void)data;
	PendingEvent ev = g_ev;
	free(g_ev.bgra);
	memset(&g_ev, 0, sizeof(g_ev));
	if (!ev.type[0]) return;
	napi_value obj, typeStr;
	napi_create_string_utf8(env, ev.type, NAPI_AUTO_LENGTH, &typeStr);
	napi_create_object(env, &obj);
	napi_set_named_property(env, obj, "type", typeStr);
	napi_value n;
	napi_create_int32(env, ev.x, &n); napi_set_named_property(env, obj, "x", n);
	napi_create_int32(env, ev.y, &n); napi_set_named_property(env, obj, "y", n);
	napi_create_int32(env, ev.w, &n); napi_set_named_property(env, obj, "width", n);
	napi_create_int32(env, ev.h, &n); napi_set_named_property(env, obj, "height", n);
	if (ev.bgra && ev.bgraLen) {
		void* abdata = NULL;
		napi_value ab;
		napi_create_arraybuffer(env, ev.bgraLen, &abdata, &ab);
		if (abdata) memcpy(abdata, ev.bgra, ev.bgraLen);
		napi_set_named_property(env, obj, "bgra", ab);
	}
	if (ev.hasText) {
		napi_value t;
		napi_create_string_utf8(env, ev.text, NAPI_AUTO_LENGTH, &t);
		napi_set_named_property(env, obj, "message", t);
	}
	free(ev.bgra);
	napi_value undef;
	napi_get_undefined(env, &undef);
	napi_call_function(env, jsCallback, jsCallback, 1, &obj, &undef);
}

static napi_value connect_fn(napi_env env, napi_callback_info info)
{
	size_t argc = 2;
	napi_value args[2];
	napi_get_cb_info(env, info, &argc, args, NULL, NULL);
	if (argc < 2) return NULL;

	char host[256] = {0}, user[128] = {0}, pass[256] = {0};
	int32_t port = 3389;
	napi_value v;
	if (napi_get_named_property(env, args[0], "host", &v) == napi_ok && v) {
		size_t L = 0; napi_get_value_string_utf8(env, v, host, sizeof(host), &L);
	}
	if (napi_get_named_property(env, args[0], "port", &v) == napi_ok && v)
		napi_get_value_int32(env, v, &port);
	if (napi_get_named_property(env, args[0], "username", &v) == napi_ok && v) {
		size_t L = 0; napi_get_value_string_utf8(env, v, user, sizeof(user), &L);
	}
	if (napi_get_named_property(env, args[0], "password", &v) == napi_ok && v) {
		size_t L = 0; napi_get_value_string_utf8(env, v, pass, sizeof(pass), &L);
	}

	napi_value an;
	napi_create_string_utf8(env, "rdp", NAPI_AUTO_LENGTH, &an);
	napi_create_threadsafe_function(env, args[1], NULL, an, 0, 1, NULL, NULL, NULL, tsfn_js, &g_tsfn);

	g_inst = frd_freerdp_new();
	if (!g_inst) return NULL;

	rdpSettings* s = g_inst->context->settings;
	frd_settings_set_string(s, FreeRDP_ServerHostname, host);
	frd_settings_set_uint32(s, FreeRDP_ServerPort, (UINT32)port);
	if (user[0]) frd_settings_set_string(s, FreeRDP_Username, user);
	if (pass[0]) frd_settings_set_string(s, FreeRDP_Password, pass);
	frd_settings_set_bool(s, FreeRDP_RedirectClipboard, FALSE);
	frd_settings_set_bool(s, FreeRDP_SoftwareGdi, TRUE);
	g_inst->PreConnect = rp_pre_connect;
	g_inst->PostConnect = rp_post_connect;
	g_inst->context->update->EndPaint = rp_end_paint;

	g_running = 1;
	pthread_t th;
	pthread_create(&th, NULL, conn_thread, NULL);
	pthread_detach(th);

	napi_value out;
	napi_create_int32(env, 0, &out);
	return out;
}

static napi_value mouse_fn(napi_env env, napi_callback_info info)
{
	size_t argc = 3;
	napi_value a[3];
	napi_get_cb_info(env, info, &argc, a, NULL, NULL);
	if (argc < 3 || !g_inst || !g_inst->context || !g_inst->context->input) return NULL;
	double fl = 0; int32_t x = 0, y = 0;
	napi_get_value_double(env, a[0], &fl);
	napi_get_value_int32(env, a[1], &x);
	napi_get_value_int32(env, a[2], &y);
	frd_input_send_mouse(g_inst->context->input, (UINT16)fl, (UINT16)x, (UINT16)y);
	return NULL;
}

static napi_value key_fn(napi_env env, napi_callback_info info)
{
	size_t argc = 2;
	napi_value a[2];
	napi_get_cb_info(env, info, &argc, a, NULL, NULL);
	if (argc < 2 || !g_inst || !g_inst->context || !g_inst->context->input) return NULL;
	bool down = true; int32_t code = 0;
	napi_get_value_bool(env, a[0], &down);
	napi_get_value_int32(env, a[1], &code);
	frd_input_send_key(g_inst->context->input,
		down ? 0 : KBD_FLAGS_RELEASE, (UINT8)code);
	return NULL;
}

static napi_value close_fn(napi_env env, napi_callback_info info)
{
	(void)env; (void)info;
	if (g_inst) {
		frd_freerdp_disconnect(g_inst);
		frd_freerdp_free(g_inst);
		g_inst = NULL;
	}
	if (g_tsfn) {
		napi_release_threadsafe_function(g_tsfn, napi_tsfn_release);
		g_tsfn = NULL;
	}
	g_running = 0;
	return NULL;
}

NAPI_MODULE_INIT()
{
	napi_value fn;
	napi_create_function(env, "connect", NAPI_AUTO_LENGTH, connect_fn, NULL, &fn);
	napi_set_named_property(env, exports, "connect", fn);
	napi_create_function(env, "sendMouse", NAPI_AUTO_LENGTH, mouse_fn, NULL, &fn);
	napi_set_named_property(env, exports, "sendMouse", fn);
	napi_create_function(env, "sendKey", NAPI_AUTO_LENGTH, key_fn, NULL, &fn);
	napi_set_named_property(env, exports, "sendKey", fn);
	napi_create_function(env, "close", NAPI_AUTO_LENGTH, close_fn, NULL, &fn);
	napi_set_named_property(env, exports, "close", fn);
	return exports;
}
