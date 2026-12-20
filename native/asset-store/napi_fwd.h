/*
 * napi_fwd.h — 本模块用到的几个 napi_* 的本地转调（鸿蒙上的 Electron 特有做法）。
 *
 * 这份 Electron 把 libelectron.so 以 RTLD_LOCAL 方式加载：链接期看不到 napi_* 符号，
 * 而给本库加一条对 libelectron.so 的 DT_NEEDED 会让进程在 dlopen 时崩溃（见
 * rsp-deps/rdp-node/napi_fwd.h 的说明）。可行的做法是把用到的每个 napi_* 在本库里定义成
 * 一个本地函数：第一次调用时从已经加载的 libelectron 里取出真实实现，再按原样转调。
 * 这样本库不留下任何未定义的 napi_* 符号，node 也能找到 napi_register_module_v1。
 *
 * ARM64 调用约定：超出 x0–x7 的参数走栈，所以每个转调都必须写真实原型，不能有省略参数的通用写法。
 * 原型取自 SDK 的 node_api.h（本文件包含的就是它）。
 */
#ifndef NAPI_FWD_H
#define NAPI_FWD_H

#include <node_api.h>
#include <dlfcn.h>

static void *g_electron_dl = NULL;
static int g_electron_tried = 0;

static void *fwd_sym(const char *name)
{
	if (!g_electron_tried) {
		const char *cands[] = {
			"libelectron.so",
			"/data/storage/el1/bundle/libs/arm64/libelectron.so",
			"/data/storage/el1/bundle/libs/arm64-v8a/libelectron.so",
			"/data/storage/el1/bundle/electron/libs/arm64-v8a/libelectron.so",
		};
		g_electron_tried = 1;
		/* 只取已经加载进进程的那一份（RTLD_NOLOAD）：按路径重新加载会造出第二份 libelectron */
		for (size_t i = 0; i < 4 && !g_electron_dl; i++)
			g_electron_dl = dlopen(cands[i], RTLD_LAZY | RTLD_NOLOAD);
		if (!g_electron_dl)
			g_electron_dl = dlopen(cands[1], RTLD_LAZY | RTLD_GLOBAL);
	}
	if (!g_electron_dl)
		return NULL;
	return dlsym(g_electron_dl, name);
}

/* FWD：返回 napi_status 的转调。P 是带参数名的参数表，A 是实参表（原样交给真实实现）。
   取不到真实实现时返回 napi_generic_failure，不跳到空指针上 */
#define FWD(N, P, A) \
	napi_status N P { \
		static napi_status (*f) P = NULL; \
		if (!f) f = (napi_status(*) P)fwd_sym(#N); \
		return f ? f A : napi_generic_failure; }

FWD(napi_get_undefined, (napi_env env, napi_value *result), (env, result))
FWD(napi_get_null, (napi_env env, napi_value *result), (env, result))
FWD(napi_create_string_utf8, (napi_env env, const char *str, size_t length, napi_value *result), (env, str, length, result))
FWD(napi_create_int32, (napi_env env, int32_t value, napi_value *result), (env, value, result))
FWD(napi_create_function, (napi_env env, const char *utf8name, size_t length, napi_callback cb, void *data, napi_value *result),
	(env, utf8name, length, cb, data, result))
FWD(napi_set_named_property, (napi_env env, napi_value object, const char *utf8name, napi_value value), (env, object, utf8name, value))
FWD(napi_get_cb_info, (napi_env env, napi_callback_info cbinfo, size_t *argc, napi_value *argv, napi_value *this_arg, void **data),
	(env, cbinfo, argc, argv, this_arg, data))
FWD(napi_get_value_string_utf8, (napi_env env, napi_value value, char *buf, size_t bufsize, size_t *result), (env, value, buf, bufsize, result))
FWD(napi_throw_error, (napi_env env, const char *code, const char *msg), (env, code, msg))

/* node_api.h 的 NAPI_MODULE_INIT 要把模块登记到 node 一侧：登记函数同样从 libelectron 里取 */
void napi_module_register(napi_module *mod)
{
	static void (*f)(napi_module *) = NULL;
	if (!f) f = (void (*)(napi_module *))fwd_sym("napi_module_register");
	if (f) f(mod);
}

#endif /* NAPI_FWD_H */
