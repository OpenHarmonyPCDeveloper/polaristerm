/*
 * asset_store.c — PolarisTerm 主进程访问关键资产存储服务（Asset Store Kit，C 接口）的最小封装。
 *
 * 用途：内嵌 Runner（ohpcd-runner）的工位令牌由主进程经身份通道保管（Runner 协议 1.3）。令牌不再写进
 *       应用数据目录里的文件，改存进系统的关键资产存储；Runner 要用的时候经通道向主进程要。
 *       这里只负责单条资产的写入、读出、删除；一条内容多长、整体分成几条，由调用方（主进程）决定。
 *
 * 约束（官方文档「新增关键资产(C/C++)」「查询关键资产(C/C++)」）：
 *   - 明文（ASSET_TAG_SECRET）一条 1–1024 字节；别名（ASSET_TAG_ALIAS）1–256 字节。
 *   - 名称带 DATA_LABEL 的附属信息不加密：这里不使用任何附属信息，调用方给的内容全部放在明文里。
 *   - 别名已经存在时新增会返回「已存在」（ASSET_DUPLICATED）：写入一律先删后加。
 *   - 访问控制设成「开机后即可访问」：Runner 不依赖锁屏状态，开机自启时就要能读到。
 *   - 不同步（ASSET_SYNC_TYPE_NEVER）：工位令牌只属于这台设备。
 *
 * 给 JavaScript 的六个函数（都是同步调用；出错时抛出 Error，code 是服务返回的结果码）：
 *   put(alias, text)   写入（覆盖同名资产）
 *   get(alias)         读出；没有这条资产时返回 null
 *   del(alias)         删除；返回删除前有没有这条资产（1 / 0）
 *   probe()            自检：写入、读出、删除一条测试资产；返回 0 表示可用，否则是服务返回的结果码
 *   delMissing()       删除一条不存在的测试资产，返回服务的结果码（要在 probe() 之后调用）；只用来在设备上
 *                      确认 del 的判断依据：服务对「删除不存在的资产」返回的是「没有这条资产」（24000002）
 *   setNonDumpable()   把当前进程（应用的主进程）设成不可转储；返回 0 表示成功，否则是 errno
 *
 * 加载方式与 RDP 原生模块相同（见 napi_fwd.h）。出错信息里只有操作名与结果码，不带任何内容。
 */
#include <errno.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/prctl.h>
#include <asset/asset_api.h>
#include "napi_fwd.h"

#define OH_MAX_SECRET 1024
#define OH_MAX_ALIAS 256
/* 自检用的测试资产：与调用方使用的别名（ohpcd-runner.identity.* / ohpcd-runner.ticket.*）不重名 */
#define OH_PROBE_ALIAS "ohpcd-runner.probe"

/* 用过的明文缓冲区清零后再释放：内容在主进程内存里停留的时间越短越好 */
static void wipe(void *p, size_t n)
{
	volatile uint8_t *v = (volatile uint8_t *)p;
	while (n--) *v++ = 0;
}

/* ───────── 不经 JavaScript 的三个基本操作：返回服务的结果码 ───────── */

static int32_t do_put(const char *alias, size_t alias_len, const uint8_t *data, uint32_t data_len)
{
	Asset_Blob alias_blob = { (uint32_t)alias_len, (uint8_t *)alias };
	Asset_Blob secret = { data_len, (uint8_t *)data };
	/* 先删掉同名资产：删不删得掉都不影响后面的判断，有问题会在新增时报出来 */
	Asset_Attr q[1] = { { .tag = ASSET_TAG_ALIAS, .value.blob = alias_blob } };
	(void)OH_Asset_Remove(q, 1);
	Asset_Attr attrs[4] = {
		{ .tag = ASSET_TAG_SECRET, .value.blob = secret },
		{ .tag = ASSET_TAG_ALIAS, .value.blob = alias_blob },
		{ .tag = ASSET_TAG_ACCESSIBILITY, .value.u32 = ASSET_ACCESSIBILITY_DEVICE_POWERED_ON },
		{ .tag = ASSET_TAG_SYNC_TYPE, .value.u32 = ASSET_SYNC_TYPE_NEVER },
	};
	return OH_Asset_Add(attrs, 4);
}

/* 读出明文。成功时 *out 指向调用方新分配的缓冲区（调用方清零并释放），*out_len 是它的长度 */
static int32_t do_get(const char *alias, size_t alias_len, uint8_t **out, uint32_t *out_len)
{
	Asset_Blob alias_blob = { (uint32_t)alias_len, (uint8_t *)alias };
	/* 要读明文必须把返回类型设成「返回全部」：解密在这时做 */
	Asset_Attr q[2] = {
		{ .tag = ASSET_TAG_ALIAS, .value.blob = alias_blob },
		{ .tag = ASSET_TAG_RETURN_TYPE, .value.u32 = ASSET_RETURN_ALL },
	};
	Asset_ResultSet rs;
	memset(&rs, 0, sizeof rs);
	int32_t rc = OH_Asset_Query(q, 2, &rs);
	if (rc != ASSET_SUCCESS) {
		OH_Asset_FreeResultSet(&rs);
		return rc;
	}
	rc = ASSET_NOT_FOUND;
	if (rs.count > 0) {
		const Asset_Attr *s = OH_Asset_ParseAttr(rs.results, ASSET_TAG_SECRET);
		if (s != NULL && s->value.blob.data != NULL && s->value.blob.size > 0) {
			uint8_t *buf = (uint8_t *)malloc(s->value.blob.size);
			if (buf == NULL) {
				OH_Asset_FreeResultSet(&rs);
				return ASSET_OUT_OF_MEMORY;
			}
			memcpy(buf, s->value.blob.data, s->value.blob.size);
			*out = buf;
			*out_len = s->value.blob.size;
			rc = ASSET_SUCCESS;
		}
	}
	OH_Asset_FreeResultSet(&rs);
	return rc;
}

static int32_t do_del(const char *alias, size_t alias_len)
{
	Asset_Blob alias_blob = { (uint32_t)alias_len, (uint8_t *)alias };
	Asset_Attr q[1] = { { .tag = ASSET_TAG_ALIAS, .value.blob = alias_blob } };
	return OH_Asset_Remove(q, 1);
}

/* ───────── JavaScript 一侧的参数与错误 ───────── */

/* 抛出错误：code 是服务的结果码，说明里只有操作名与结果码 */
static void throw_asset(napi_env env, const char *what, int32_t rc)
{
	char code[16];
	char msg[160];
	snprintf(code, sizeof code, "%d", (int)rc);
	snprintf(msg, sizeof msg, "关键资产存储服务：%s失败（结果码 %d）", what, (int)rc);
	napi_throw_error(env, code, msg);
}

static void throw_usage(napi_env env, const char *msg)
{
	napi_throw_error(env, "ASSET_USAGE", msg);
}

/* 取出一个字符串参数：按 UTF-8 字节计不得超过 max。出错时抛出错误并返回 NULL */
static char *arg_string(napi_env env, napi_value v, size_t max, const char *name)
{
	size_t len = 0;
	if (napi_get_value_string_utf8(env, v, NULL, 0, &len) != napi_ok) {
		throw_usage(env, "参数必须是字符串");
		return NULL;
	}
	if (len == 0 || len > max) {
		char msg[96];
		snprintf(msg, sizeof msg, "%s的长度必须在 1–%lu 字节之间", name, (unsigned long)max);
		throw_usage(env, msg);
		return NULL;
	}
	char *buf = (char *)malloc(len + 1);
	if (buf == NULL) {
		throw_asset(env, "分配内存", ASSET_OUT_OF_MEMORY);
		return NULL;
	}
	if (napi_get_value_string_utf8(env, v, buf, len + 1, &len) != napi_ok) {
		free(buf);
		throw_usage(env, "参数必须是字符串");
		return NULL;
	}
	return buf;
}

/* ───────── 给 JavaScript 的六个函数 ───────── */

static napi_value asset_put(napi_env env, napi_callback_info info)
{
	size_t argc = 2;
	napi_value argv[2] = { NULL, NULL };
	napi_value undef = NULL;
	(void)napi_get_cb_info(env, info, &argc, argv, NULL, NULL);
	if (argc < 2) {
		throw_usage(env, "put 需要（别名, 内容）两个参数");
		return NULL;
	}
	char *alias = arg_string(env, argv[0], OH_MAX_ALIAS, "别名");
	if (alias == NULL) return NULL;
	char *text = arg_string(env, argv[1], OH_MAX_SECRET, "内容");
	if (text == NULL) {
		wipe(alias, strlen(alias));
		free(alias);
		return NULL;
	}
	int32_t rc = do_put(alias, strlen(alias), (const uint8_t *)text, (uint32_t)strlen(text));
	wipe(text, strlen(text));
	free(text);
	wipe(alias, strlen(alias));
	free(alias);
	if (rc != ASSET_SUCCESS) {
		throw_asset(env, "新增", rc);
		return NULL;
	}
	(void)napi_get_undefined(env, &undef);
	return undef;
}

static napi_value asset_get(napi_env env, napi_callback_info info)
{
	size_t argc = 1;
	napi_value argv[1] = { NULL };
	napi_value out = NULL;
	(void)napi_get_cb_info(env, info, &argc, argv, NULL, NULL);
	if (argc < 1) {
		throw_usage(env, "get 需要（别名）一个参数");
		return NULL;
	}
	char *alias = arg_string(env, argv[0], OH_MAX_ALIAS, "别名");
	if (alias == NULL) return NULL;
	uint8_t *buf = NULL;
	uint32_t len = 0;
	int32_t rc = do_get(alias, strlen(alias), &buf, &len);
	wipe(alias, strlen(alias));
	free(alias);
	if (rc == ASSET_NOT_FOUND) {
		/* 没有这条资产：返回 JavaScript 的 null。回调直接返回空指针时，JavaScript 拿到的是 undefined */
		(void)napi_get_null(env, &out);
		return out;
	}
	if (rc != ASSET_SUCCESS) {
		throw_asset(env, "查询", rc);
		return NULL;
	}
	napi_status st = napi_create_string_utf8(env, (const char *)buf, len, &out);
	wipe(buf, len);
	free(buf);
	if (st != napi_ok) {
		throw_asset(env, "转换查询结果", ASSET_SERVICE_UNAVAILABLE);
		return NULL;
	}
	return out;
}

static napi_value asset_del(napi_env env, napi_callback_info info)
{
	size_t argc = 1;
	napi_value argv[1] = { NULL };
	napi_value out = NULL;
	(void)napi_get_cb_info(env, info, &argc, argv, NULL, NULL);
	if (argc < 1) {
		throw_usage(env, "del 需要（别名）一个参数");
		return NULL;
	}
	char *alias = arg_string(env, argv[0], OH_MAX_ALIAS, "别名");
	if (alias == NULL) return NULL;
	int32_t rc = do_del(alias, strlen(alias));
	wipe(alias, strlen(alias));
	free(alias);
	/* 没有这条资产也算删除成功，只是返回「删除前没有」 */
	if (rc != ASSET_SUCCESS && rc != ASSET_NOT_FOUND) {
		throw_asset(env, "删除", rc);
		return NULL;
	}
	(void)napi_create_int32(env, rc == ASSET_SUCCESS ? 1 : 0, &out);
	return out;
}

static napi_value asset_probe(napi_env env, napi_callback_info info)
{
	napi_value out = NULL;
	(void)env;
	(void)info;
	static const char probe_text[] = "probe";
	uint8_t *buf = NULL;
	uint32_t len = 0;
	int32_t rc = do_put(OH_PROBE_ALIAS, sizeof(OH_PROBE_ALIAS) - 1, (const uint8_t *)probe_text,
		(uint32_t)sizeof(probe_text) - 1);
	if (rc == ASSET_SUCCESS) {
		rc = do_get(OH_PROBE_ALIAS, sizeof(OH_PROBE_ALIAS) - 1, &buf, &len);
		if (rc == ASSET_SUCCESS) {
			bool same = len == sizeof(probe_text) - 1 && memcmp(buf, probe_text, len) == 0;
			wipe(buf, len);
			free(buf);
			if (!same) rc = ASSET_DATA_CORRUPTED;
		}
		int32_t del_rc = do_del(OH_PROBE_ALIAS, sizeof(OH_PROBE_ALIAS) - 1);
		if (rc == ASSET_SUCCESS && del_rc != ASSET_SUCCESS) rc = del_rc;
	}
	(void)napi_create_int32(env, rc, &out);
	return out;
}

/* 删除一条不存在的资产，返回服务的结果码。probe() 做完后测试资产已经不在了，所以在它之后调用 */
static napi_value asset_del_missing(napi_env env, napi_callback_info info)
{
	napi_value out = NULL;
	(void)info;
	int32_t rc = do_del(OH_PROBE_ALIAS, sizeof(OH_PROBE_ALIAS) - 1);
	(void)napi_create_int32(env, rc, &out);
	return out;
}

/*
 * 把当前进程设成不可转储。设置之后，/proc/<进程号>/ 下与环境变量、内存映射、打开的文件有关的条目，对同一个系统身份的
 * 其它进程不再可读，也不能对本进程使用 ptrace。内嵌的 Runner（ohpcd-runner）自己已经这样设置；主进程经身份通道
 * 保管着工位令牌与票据，照此设置。返回 0 表示成功，否则是 errno（调用方只记录，不影响别的功能）。
 */
static napi_value asset_set_non_dumpable(napi_env env, napi_callback_info info)
{
	napi_value out = NULL;
	(void)info;
	int rc = prctl(PR_SET_DUMPABLE, 0) == 0 ? 0 : errno;
	(void)napi_create_int32(env, rc, &out);
	return out;
}

NAPI_MODULE_INIT()
{
	const struct { const char *name; napi_callback cb; } fns[] = {
		{ "put", asset_put },
		{ "get", asset_get },
		{ "del", asset_del },
		{ "probe", asset_probe },
		{ "delMissing", asset_del_missing },
		{ "setNonDumpable", asset_set_non_dumpable },
	};
	for (size_t i = 0; i < sizeof fns / sizeof fns[0]; i++) {
		napi_value fn = NULL;
		if (napi_create_function(env, fns[i].name, NAPI_AUTO_LENGTH, fns[i].cb, NULL, &fn) != napi_ok) return NULL;
		if (napi_set_named_property(env, exports, fns[i].name, fn) != napi_ok) return NULL;
	}
	return exports;
}
