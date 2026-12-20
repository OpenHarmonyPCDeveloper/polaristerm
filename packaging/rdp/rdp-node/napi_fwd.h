/**
 * napi_fwd.h — self-contained napi_* forwarders (OHOS Electron workaround).
 *
 * This Electron build loads libelectron.so RTLD_LOCAL: napi_* symbols are
 * invisible to linker relocation, and DT_NEEDED libelectron.so segfaults the
 * process at dlopen (proven by the E1/stub bisect, 2026-09-29). The proven
 * escape is libnapi_bridge.so's approach: DEFINE each napi_* used by this
 * addon as a local function that dlsym's the real implementation from the
 * already-loaded libelectron (RTLD_NOLOAD) at first call and tail-calls it.
 * With zero undefined napi symbols the addon links clean (no electron
 * NEEDED, no -z undefs) and node finds napi_register_module_v1 via dlsym.
 *
 * ARM64 ABI note (from libnapi_bridge V2): forwarders must use the real
 * prototype — register-passed args beyond x0-x7 go on the stack, so no
 * catch-all varargs shims.
 */
#ifndef NAPI_FWD_H
#define NAPI_FWD_H

#include <node_api.h>
#include <dlfcn.h>

static void* g_electron_dl = NULL;
static int g_electron_tried = 0;
static void* fwd_sym(const char* name)
{
	if (!g_electron_tried) {
		g_electron_tried = 1;
		/* libelectron is RTLD_LOCAL: RTLD_DEFAULT (global scope) NEVER sees
		 * its symbols — the old fallback to RTLD_DEFAULT was the delayed-
		 * SEGV root cause (every dlsym returned NULL → macro tail-called a
		 * NULL fn pointer seconds later). Try all known paths with NOLOAD
		 * first ("return handle if already in process"), then actually
		 * dlopen with RTLD_GLOBAL as last resort. */
		const char* cands[] = {
			"libelectron.so",
			"/data/storage/el1/bundle/libs/arm64/libelectron.so",
			"/data/storage/el1/bundle/libs/arm64-v8a/libelectron.so",
			"/data/storage/el1/bundle/electron/libs/arm64-v8a/libelectron.so",
		};
		for (size_t i = 0; i < 4 && !g_electron_dl; i++)
			g_electron_dl = dlopen(cands[i], RTLD_LAZY | RTLD_NOLOAD);
		if (!g_electron_dl)
			g_electron_dl = dlopen(cands[1], RTLD_LAZY | RTLD_GLOBAL);
	}
	if (!g_electron_dl)
		return NULL;
	return dlsym(g_electron_dl, name);
}

#define FWD1(R, N, A, a) \
	static R (*fwd_##N) A = NULL; \
	if (!fwd_##N) fwd_##N = (R(*) A)fwd_sym(#N); \
	if (!fwd_##N) return napi_generic_failure; \
	return fwd_##N(a)
#define FWD2(R, N, A, a, b) \
	static R (*fwd_##N) A = NULL; \
	if (!fwd_##N) fwd_##N = (R(*) A)fwd_sym(#N); \
	if (!fwd_##N) return napi_generic_failure; \
	return fwd_##N(a, b)
#define FWD3(R, N, A, a, b, c) \
	static R (*fwd_##N) A = NULL; \
	if (!fwd_##N) fwd_##N = (R(*) A)fwd_sym(#N); \
	if (!fwd_##N) return napi_generic_failure; \
	return fwd_##N(a, b, c)
#define FWD4(R, N, A, a, b, c, d) \
	static R (*fwd_##N) A = NULL; \
	if (!fwd_##N) fwd_##N = (R(*) A)fwd_sym(#N); \
	if (!fwd_##N) return napi_generic_failure; \
	return fwd_##N(a, b, c, d)

/* ---- each napi_* used by rdp_node.c / rdp_stub.c, exact prototypes ---- */

napi_status napi_get_undefined(napi_env env, napi_value* result)
{ FWD2(napi_status, napi_get_undefined, (napi_env, napi_value*), env, result); }

napi_status napi_create_string_utf8(napi_env env, const char* str, size_t length, napi_value* result)
{ FWD4(napi_status, napi_create_string_utf8, (napi_env, const char*, size_t, napi_value*), env, str, length, result); }

napi_status napi_create_object(napi_env env, napi_value* result)
{ FWD2(napi_status, napi_create_object, (napi_env, napi_value*), env, result); }

napi_status napi_set_named_property(napi_env env, napi_value object, const char* utf8name, napi_value value)
{ FWD4(napi_status, napi_set_named_property, (napi_env, napi_value, const char*, napi_value), env, object, utf8name, value); }

napi_status napi_create_int32(napi_env env, int32_t value, napi_value* result)
{ FWD3(napi_status, napi_create_int32, (napi_env, int32_t, napi_value*), env, value, result); }
napi_status napi_create_double(napi_env env, double value, napi_value* result)
{ FWD3(napi_status, napi_create_double, (napi_env, double, napi_value*), env, value, result); }

napi_status napi_create_function(napi_env env, const char* utf8name, size_t length, napi_callback cb, void* data, napi_value* result)
{
	static napi_status (*f)(napi_env, const char*, size_t, napi_callback, void*, napi_value*) = NULL;
	if (!f) f = (napi_status(*)(napi_env, const char*, size_t, napi_callback, void*, napi_value*))fwd_sym("napi_create_function");
	if (!f) return napi_generic_failure;
	return f(env, utf8name, length, cb, data, result);
}

napi_status napi_get_cb_info(napi_env env, napi_callback_info cbinfo, size_t* argc, napi_value* argv, napi_value* this_arg, void** data)
{
	static napi_status (*f)(napi_env, napi_callback_info, size_t*, napi_value*, napi_value*, void**) = NULL;
	if (!f) f = (napi_status(*)(napi_env, napi_callback_info, size_t*, napi_value*, napi_value*, void**))fwd_sym("napi_get_cb_info");
	if (!f) return napi_generic_failure;
	return f(env, cbinfo, argc, argv, this_arg, data);
}

napi_status napi_get_named_property(napi_env env, napi_value object, const char* utf8name, napi_value* result)
{ FWD4(napi_status, napi_get_named_property, (napi_env, napi_value, const char*, napi_value*), env, object, utf8name, result); }

napi_status napi_get_value_string_utf8(napi_env env, napi_value value, char* buf, size_t bufsize, size_t* result)
{
	static napi_status (*f)(napi_env, napi_value, char*, size_t, size_t*) = NULL;
	if (!f) f = (napi_status(*)(napi_env, napi_value, char*, size_t, size_t*))fwd_sym("napi_get_value_string_utf8");
	if (!f) return napi_generic_failure;
	return f(env, value, buf, bufsize, result);
}

napi_status napi_get_value_int32(napi_env env, napi_value value, int32_t* result)
{ FWD3(napi_status, napi_get_value_int32, (napi_env, napi_value, int32_t*), env, value, result); }

napi_status napi_get_value_bool(napi_env env, napi_value value, bool* result)
{ FWD3(napi_status, napi_get_value_bool, (napi_env, napi_value, bool*), env, value, result); }

napi_status napi_get_value_double(napi_env env, napi_value value, double* result)
{ FWD3(napi_status, napi_get_value_double, (napi_env, napi_value, double*), env, value, result); }

napi_status napi_create_arraybuffer(napi_env env, size_t byte_length, void** data, napi_value* result)
{
	static napi_status (*f)(napi_env, size_t, void**, napi_value*) = NULL;
	if (!f) f = (napi_status(*)(napi_env, size_t, void**, napi_value*))fwd_sym("napi_create_arraybuffer");
	if (!f) return napi_generic_failure;
	return f(env, byte_length, data, result);
}

napi_status napi_call_function(napi_env env, napi_value recv, napi_value func, size_t argc, const napi_value* argv, napi_value* result)
{
	static napi_status (*f)(napi_env, napi_value, napi_value, size_t, const napi_value*, napi_value*) = NULL;
	if (!f) f = (napi_status(*)(napi_env, napi_value, napi_value, size_t, const napi_value*, napi_value*))fwd_sym("napi_call_function");
	if (!f) return napi_generic_failure;
	return f(env, recv, func, argc, argv, result);
}

napi_status napi_throw_type_error(napi_env env, const char* code, const char* msg)
{ FWD3(napi_status, napi_throw_type_error, (napi_env, const char*, const char*), env, code, msg); }

napi_status napi_throw_error(napi_env env, const char* code, const char* msg)
{ FWD3(napi_status, napi_throw_error, (napi_env, const char*, const char*), env, code, msg); }

napi_status napi_create_threadsafe_function(napi_env env, napi_value func, napi_value async_resource, napi_value async_resource_name, size_t max_queue_size, size_t initial_thread_count, void* thread_finalize_data, napi_finalize thread_finalize_cb, void* context, napi_threadsafe_function_call_js call_js_cb, napi_threadsafe_function* result)
{
	static napi_status (*f)(napi_env, napi_value, napi_value, napi_value, size_t, size_t, void*, napi_finalize, void*, napi_threadsafe_function_call_js, napi_threadsafe_function*) = NULL;
	if (!f) f = (napi_status(*)(napi_env, napi_value, napi_value, napi_value, size_t, size_t, void*, napi_finalize, void*, napi_threadsafe_function_call_js, napi_threadsafe_function*))fwd_sym("napi_create_threadsafe_function");
	if (!f) return napi_generic_failure;
	return f(env, func, async_resource, async_resource_name, max_queue_size, initial_thread_count, thread_finalize_data, thread_finalize_cb, context, call_js_cb, result);
}

napi_status napi_release_threadsafe_function(napi_threadsafe_function func, napi_threadsafe_function_release_mode mode)
{ FWD2(napi_status, napi_release_threadsafe_function, (napi_threadsafe_function, napi_threadsafe_function_release_mode), func, mode); }

napi_status napi_call_threadsafe_function(napi_threadsafe_function func, void* data, napi_threadsafe_function_call_mode mode)
{ FWD3(napi_status, napi_call_threadsafe_function, (napi_threadsafe_function, void*, napi_threadsafe_function_mode), func, data, mode); }

/* node_api.h's NAPI_MODULE_INIT references the node-side registrar */
void napi_module_register(napi_module* mod)
{
	static void (*f)(napi_module*) = NULL;
	if (!f) f = (void(*)(napi_module*))fwd_sym("napi_module_register");
	if (f) f(mod);
}

#endif /* NAPI_FWD_H */
