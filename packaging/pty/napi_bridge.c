/*
 * napi_bridge.c (v2 - exact typed forwarders)
 *
 * Purpose: pty (node-pty native addon) runs inside Electron's node runtime on
 * HarmonyOS. Its UND napi_* symbols must NOT bind to libace_napi.z.so (ArkTS
 * impl, poisons the process with "[CheckThread] ecma_vm destructed" abort).
 * This bridge is linked as a direct DT_NEEDED dep of libpty_pty.so, so musl
 * resolves pty's napi_* inside the dependency closure (BFS, before global
 * scope) and every call is forwarded through dlsym(libelectron) - i.e. the
 * real node implementation.
 *
 * v1 used a uniform (void*,...,void*) 6-arg signature for every forwarder.
 * That is an ABI disaster: napi_create_threadsafe_function takes 11 args
 * (x0-x7 + 3 stack slots); a 6-arg forwarder drops the stack args and feeds
 * garbage into x6/x7 -> SIGSEGV inside napi_module_register_by_symbol/init().
 * v2 declares every forwarder with its exact real signature (verified against
 * hap/nah/package/include/{node_api.h,js_native_api.h} - the headers pty is
 * compiled with). All opaque handles are pointer-sized; the only non-pointer
 * arg classes are size_t/uint32_t/int32_t/bool/double and they are typed
 * exactly (double matters: ARM64 passes FP args in v-registers).
 *
 * Fail-fast: if libelectron can't be resolved, forwarders return
 * napi_generic_failure (or no-op for void fns) instead of crashing.
 */

#include <dlfcn.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <stdbool.h>
#include <stdint.h>

/* ---- opaque NAPI types (ABI-identical to js_native_api.h) ---- */
typedef void *napi_env;
typedef void *napi_value;
typedef void *napi_ref;
typedef void *napi_callback_info;
typedef void *napi_handle_scope;
typedef void *napi_escapable_handle_scope;
typedef void *napi_threadsafe_function;
typedef void *napi_async_context;
typedef void *napi_extended_error_info;
typedef void *napi_property_descriptor; /* used as const ...* */
typedef void *napi_callback_struct;     /* napi_callback: fn ptr, ptr-sized   */
typedef void *napi_finalize_fn;         /* napi_finalize: fn ptr, ptr-sized   */
typedef void *napi_tsfn_call_js;        /* threadsafe call_js_cb, ptr-sized   */
typedef int   napi_status;              /* enum */
typedef int   napi_valuetype;
typedef int   napi_threadsafe_function_release_mode;
typedef int   napi_threadsafe_function_call_mode;
typedef void *node_api_basic_env;

#define NAPI_OK ((napi_status)0)
#define NAPI_GENERIC_FAILURE ((napi_status)1)

/* ---- logging ---- */
static void bridge_log(const char *msg) {
    const char *p = getenv("BRIDGE_LOG_PATH");
    /* hard fallback: bundle-level cache always exists and is app-writable */
    if (!p || !*p) p = "/data/app/el2/100/base/com.developed.ohpcd.ai.terminal/cache/bridge-init.log";
    FILE *f = fopen(p, "a");
    if (!f) return;
    fprintf(f, "[bridge] %s\n", msg);
    fclose(f);
}

/* ---- symbol table ---- */
#define BRIDGE_SYMS(F) \
    F(napi_add_finalizer) \
    F(napi_call_function) \
    F(napi_call_threadsafe_function) \
    F(napi_close_escapable_handle_scope) \
    F(napi_close_handle_scope) \
    F(napi_create_double) \
    F(napi_create_error) \
    F(napi_create_function) \
    F(napi_create_object) \
    F(napi_create_reference) \
    F(napi_create_string_utf8) \
    F(napi_create_threadsafe_function) \
    F(napi_create_type_error) \
    F(napi_define_properties) \
    F(napi_delete_reference) \
    F(napi_escape_handle) \
    F(napi_fatal_error) \
    F(napi_get_and_clear_last_exception) \
    F(napi_get_array_length) \
    F(napi_get_cb_info) \
    F(napi_get_element) \
    F(napi_get_last_error_info) \
    F(napi_get_named_property) \
    F(napi_get_property) \
    F(napi_get_reference_value) \
    F(napi_get_undefined) \
    F(napi_get_value_bool) \
    F(napi_get_value_int32) \
    F(napi_get_value_string_utf8) \
    F(napi_has_property) \
    F(napi_is_array) \
    F(napi_is_exception_pending) \
    F(napi_open_escapable_handle_scope) \
    F(napi_open_handle_scope) \
    F(napi_release_threadsafe_function) \
    F(napi_set_named_property) \
    F(napi_throw) \
    F(napi_typeof)

#define BRIDGE_ENUM(name) BRIDGE_IDX_##name,
enum { BRIDGE_SYMS(BRIDGE_ENUM) BRIDGE_SYM_COUNT };

static void *g_electron = NULL;
static void *g_fn[BRIDGE_SYM_COUNT];
static int g_resolved = 0;
static void bridge_init(void);
static const char *g_sym_names[BRIDGE_SYM_COUNT] = {
    "napi_add_finalizer",
    "napi_call_function",
    "napi_call_threadsafe_function",
    "napi_close_escapable_handle_scope",
    "napi_close_handle_scope",
    "napi_create_double",
    "napi_create_error",
    "napi_create_function",
    "napi_create_object",
    "napi_create_reference",
    "napi_create_string_utf8",
    "napi_create_threadsafe_function",
    "napi_create_type_error",
    "napi_define_properties",
    "napi_delete_reference",
    "napi_escape_handle",
    "napi_fatal_error",
    "napi_get_and_clear_last_exception",
    "napi_get_array_length",
    "napi_get_cb_info",
    "napi_get_element",
    "napi_get_last_error_info",
    "napi_get_named_property",
    "napi_get_property",
    "napi_get_reference_value",
    "napi_get_undefined",
    "napi_get_value_bool",
    "napi_get_value_int32",
    "napi_get_value_string_utf8",
    "napi_has_property",
    "napi_is_array",
    "napi_is_exception_pending",
    "napi_open_escapable_handle_scope",
    "napi_open_handle_scope",
    "napi_release_threadsafe_function",
    "napi_set_named_property",
    "napi_throw",
    "napi_typeof"
};

static void *bsym(int idx) {
    if (!g_resolved) bridge_init();
    if (!g_electron) return NULL;
    return g_fn[idx];
}

/*
 * Constructor is intentionally trivial: NO dlopen here. musl runs
 * constructors while still holding its dlopen lock, and a constructor-side
 * dlopen (especially with an absolute path that misses the name lookup) can
 * remap the multi-hundred-MB libelectron inside the lock -> hang / deadlock
 * with zero logs (observed on device: pty-debug stops at [dlopen-enter],
 * no signal, process respawning).
 *
 * Real resolution happens lazily in bsym() on the first forwarded call, which
 * occurs from pty's init() AFTER musl's dlopen(libpty) has returned (node
 * calls napi_module_register_by_symbol outside the loader lock). Only the
 * SHORT name is used with RTLD_NOLOAD - it matches the name libelectron was
 * registered under. A miss NEVER triggers a real load (a real load by
 * absolute path would create a second live copy of libelectron).
 */
__attribute__((constructor))
static void bridge_init(void) {
    char buf[512];
    g_resolved = 1; /* never re-enter even on failure */
    bridge_log("[ctor] static bridge alive (lazy resolution)");

    const char *h = dlopen("libelectron.so", RTLD_LAZY | RTLD_LOCAL | RTLD_NOLOAD);
    snprintf(buf, sizeof buf, "NOLOAD short libelectron.so -> %s", h ? "HIT" : "miss");
    bridge_log(buf);
    if (!h) {
        /* last resort: env path, still NOLOAD-only, basename already tried */
        const char *env = getenv("ELECTRON_LIB_PATH");
        snprintf(buf, sizeof buf, "env ELECTRON_LIB_PATH=%s", env ? env : "<unset>");
        bridge_log(buf);
        if (env && *env) {
            h = dlopen(env, RTLD_LAZY | RTLD_LOCAL | RTLD_NOLOAD);
            snprintf(buf, sizeof buf, "NOLOAD env -> %s", h ? "HIT" : "miss");
            bridge_log(buf);
        }
    }
    if (!h) {
        bridge_log("FATAL: libelectron not resolvable; forwarders fail fast");
        return;
    }
    g_electron = h;
    int i, miss = 0;
    for (i = 0; i < BRIDGE_SYM_COUNT; i++) {
        g_fn[i] = dlsym(g_electron, g_sym_names[i]);
        if (!g_fn[i]) {
            snprintf(buf, sizeof buf, "MISS %s", g_sym_names[i]);
            bridge_log(buf);
            miss++;
        }
    }
    snprintf(buf, sizeof buf, "resolved %d/%d symbols%s",
             BRIDGE_SYM_COUNT - miss, BRIDGE_SYM_COUNT,
             miss ? " (misses above)" : "");
    bridge_log(buf);
}

/*
 * Forwarders. params = full declaration list (parenthesized), args = bare
 * parameter names (parenthesized). __typeof__(&itself) types the dlsym
 * pointer, so the exact signature is still written exactly once per function.
 */

#define FWD_RET(name, params, args) \
    napi_status name params { \
        void *p = bsym(BRIDGE_IDX_##name); \
        if (!p) return NAPI_GENERIC_FAILURE; \
        return ((__typeof__(&(name)))p) args; \
    }

#define FWD_VOID(name, params, args) \
    void name params { \
        void *p = bsym(BRIDGE_IDX_##name); \
        if (!p) return; \
        ((__typeof__(&(name)))p) args; \
    }

/* ---------- 6-arg napi_status ---------- */
FWD_RET(napi_add_finalizer,
    (napi_env env, napi_value js_object, void *finalize_data, napi_finalize_fn finalize_cb, void *finalize_hint, napi_ref *result),
    (env, js_object, finalize_data, finalize_cb, finalize_hint, result))
FWD_RET(napi_call_function,
    (napi_env env, napi_value recv, napi_value func, size_t argc, const napi_value *argv, napi_value *result),
    (env, recv, func, argc, argv, result))
FWD_RET(napi_create_function,
    (napi_env env, const char *utf8name, size_t length, napi_callback_struct cb, void *data, napi_value *result),
    (env, utf8name, length, cb, data, result))
FWD_RET(napi_create_string_utf8,
    (napi_env env, const char *str, size_t length, napi_value *result),
    (env, str, length, result))
FWD_RET(napi_define_properties,
    (napi_env env, napi_value object, size_t property_count, const napi_property_descriptor *properties),
    (env, object, property_count, properties))
FWD_RET(napi_get_cb_info,
    (napi_env env, napi_callback_info cbinfo, size_t *argc, napi_value *argv, void **this_arg, void **data),
    (env, cbinfo, argc, argv, this_arg, data))
FWD_RET(napi_get_value_string_utf8,
    (napi_env env, napi_value value, char *buf, size_t bufsize, size_t *result),
    (env, value, buf, bufsize, result))

/* ---------- 11-arg napi_status ---------- */
FWD_RET(napi_create_threadsafe_function,
    (napi_env env, napi_value func, napi_value async_resource, napi_value async_resource_name, size_t max_queue_size, size_t initial_thread_count, void *thread_finalize_data, napi_finalize_fn thread_finalize_cb, napi_async_context context, napi_tsfn_call_js call_js_cb, napi_threadsafe_function *result),
    (env, func, async_resource, async_resource_name, max_queue_size, initial_thread_count, thread_finalize_data, thread_finalize_cb, context, call_js_cb, result))

/* ---------- 4-arg napi_status ---------- */
FWD_RET(napi_create_error,
    (napi_env env, napi_value code, napi_value msg, napi_value *result),
    (env, code, msg, result))
FWD_RET(napi_create_object,
    (napi_env env, napi_value *result),
    (env, result))
FWD_RET(napi_create_reference,
    (napi_env env, napi_value value, uint32_t initial_refcount, napi_ref *result),
    (env, value, initial_refcount, result))
FWD_RET(napi_create_type_error,
    (napi_env env, napi_value code, napi_value msg, napi_value *result),
    (env, code, msg, result))
FWD_RET(napi_escape_handle,
    (napi_env env, napi_escapable_handle_scope scope, napi_value escapee, napi_value *result),
    (env, scope, escapee, result))
FWD_RET(napi_get_array_length,
    (napi_env env, napi_value value, uint32_t *result),
    (env, value, result))
FWD_RET(napi_get_element,
    (napi_env env, napi_value object, uint32_t index, napi_value *result),
    (env, object, index, result))
FWD_RET(napi_get_named_property,
    (napi_env env, napi_value object, const char *utf8name, napi_value *result),
    (env, object, utf8name, result))
FWD_RET(napi_get_property,
    (napi_env env, napi_value object, napi_value key, napi_value *result),
    (env, object, key, result))
FWD_RET(napi_get_reference_value,
    (napi_env env, napi_ref ref, napi_value *result),
    (env, ref, result))
FWD_RET(napi_set_named_property,
    (napi_env env, napi_value object, const char *utf8name, napi_value value),
    (env, object, utf8name, value))

/* ---------- 3-arg napi_status ---------- */
FWD_RET(napi_call_threadsafe_function,
    (napi_threadsafe_function func, void *data, napi_threadsafe_function_call_mode is_blocking),
    (func, data, is_blocking))
FWD_RET(napi_create_double,
    (napi_env env, double value, napi_value *result),
    (env, value, result))
FWD_RET(napi_release_threadsafe_function,
    (napi_threadsafe_function func, napi_threadsafe_function_release_mode mode),
    (func, mode))

/* ---------- 2-arg napi_status ---------- */
FWD_RET(napi_close_escapable_handle_scope,
    (napi_env env, napi_escapable_handle_scope scope),
    (env, scope))
FWD_RET(napi_close_handle_scope,
    (napi_env env, napi_handle_scope scope),
    (env, scope))
FWD_RET(napi_delete_reference,
    (node_api_basic_env env, napi_ref ref),
    (env, ref))
FWD_RET(napi_get_and_clear_last_exception,
    (napi_env env, napi_value *result),
    (env, result))
FWD_RET(napi_get_last_error_info,
    (node_api_basic_env env, const napi_extended_error_info **result),
    (env, result))
FWD_RET(napi_get_undefined,
    (napi_env env, napi_value *result),
    (env, result))
FWD_RET(napi_get_value_bool,
    (napi_env env, napi_value value, bool *result),
    (env, value, result))
FWD_RET(napi_get_value_int32,
    (napi_env env, napi_value value, int32_t *result),
    (env, value, result))
FWD_RET(napi_has_property,
    (napi_env env, napi_value object, napi_value key, bool *result),
    (env, object, key, result))
FWD_RET(napi_is_array,
    (napi_env env, napi_value value, bool *result),
    (env, value, result))
FWD_RET(napi_is_exception_pending,
    (napi_env env, bool *result),
    (env, result))
FWD_RET(napi_open_escapable_handle_scope,
    (napi_env env, napi_escapable_handle_scope *result),
    (env, result))
FWD_RET(napi_open_handle_scope,
    (napi_env env, napi_handle_scope *result),
    (env, result))
FWD_RET(napi_throw,
    (napi_env env, napi_value error),
    (env, error))
FWD_RET(napi_typeof,
    (napi_env env, napi_value value, napi_valuetype *result),
    (env, value, result))

/* ---------- 4-arg void (noreturn) ---------- */
FWD_VOID(napi_fatal_error,
    (const char *location, size_t location_len, const char *message, size_t message_len),
    (location, location_len, message, message_len))
