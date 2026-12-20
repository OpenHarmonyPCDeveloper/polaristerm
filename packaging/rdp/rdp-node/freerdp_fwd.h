/**
 * freerdp_fwd.h — runtime-resolved freerdp function calls (OHOS loader fix).
 *
 * On OHOS, having direct function references to freerdp symbols in the same
 * translation unit as NAPI code causes the process to segfault when any
 * napi-exported function is called (2026-10-08 bisect: headers-only ✅,
 * function references ❌). The root cause is likely PLT/GOT relocation
 * layout when the .so is loaded. Solution: same pattern as napi_fwd.h —
 * resolve functions via dlsym on the already-loaded self at first call.
 */
#ifndef FREERDP_FWD_H
#define FREERDP_FWD_H

#include <dlfcn.h>
#include <freerdp/freerdp.h>
#include <freerdp/gdi/gdi.h>
#include <freerdp/input.h>
#include <winpr/wtypes.h>
#include <winpr/synch.h>

static void* g_self = NULL;
static void* frd(const char* name)
{
	if (!g_self) g_self = dlopen(NULL, RTLD_LAZY); /* self handle */
	if (!g_self) return NULL;
	return dlsym(g_self, name);
}

#define FRD_DECL(ret, name, args, argnames) \
	static ret (*fwd_##name) args = NULL; \
	if (!fwd_##name) fwd_##name = (ret(*) args)frd(#name); \
	if (!fwd_##name) return (ret)0; \
	return fwd_##name argnames

/* freerdp lifecycle */
freerdp* frd_freerdp_new(void)
{ FRD_DECL(freerdp*, freerdp_new, (void), ()); }

void frd_freerdp_free(freerdp* instance)
{
	static void (*f)(freerdp*) = NULL;
	if (!f) f = (void(*)(freerdp*))frd("freerdp_free");
	if (f) f(instance);
}

BOOL frd_freerdp_connect(freerdp* instance)
{ FRD_DECL(BOOL, freerdp_connect, (freerdp*), (instance)); }

void frd_freerdp_disconnect(freerdp* instance)
{
	static void (*f)(freerdp*) = NULL;
	if (!f) f = (void(*)(freerdp*))frd("freerdp_disconnect");
	if (f) f(instance);
}

BOOL frd_freerdp_shall_disconnect(freerdp* instance)
{ FRD_DECL(BOOL, freerdp_shall_disconnect, (freerdp*), (instance)); }

DWORD frd_freerdp_get_event_handles(freerdp* instance, HANDLE* events, DWORD count)
{ FRD_DECL(DWORD, freerdp_get_event_handles, (freerdp*, HANDLE*, DWORD), (instance, events, count)); }

BOOL frd_freerdp_check_event_handles(freerdp* instance)
{ FRD_DECL(BOOL, freerdp_check_event_handles, (freerdp*), (instance)); }

UINT32 frd_freerdp_get_last_error(rdpContext* context)
{ FRD_DECL(UINT32, freerdp_get_last_error, (rdpContext*), (context)); }

/* settings */
BOOL frd_settings_set_string(rdpSettings* settings, FreeRDP_Settings_Keys_String id, const char* value)
{
	static BOOL (*f)(rdpSettings*, FreeRDP_Settings_Keys_String, const char*) = NULL;
	if (!f) f = (BOOL(*)(rdpSettings*, FreeRDP_Settings_Keys_String, const char*))frd("freerdp_settings_set_string");
	if (!f) return FALSE;
	return f(settings, id, value);
}

const char* frd_settings_get_string(rdpSettings* settings, FreeRDP_Settings_Keys_String id)
{
	static const char* (*f)(rdpSettings*, FreeRDP_Settings_Keys_String) = NULL;
	if (!f) f = (const char*(*)(rdpSettings*, FreeRDP_Settings_Keys_String))frd("freerdp_settings_get_string");
	if (!f) return NULL;
	return f(settings, id);
}

BOOL frd_settings_set_uint32(rdpSettings* settings, FreeRDP_Settings_Keys_UInt32 id, UINT32 value)
{
	static BOOL (*f)(rdpSettings*, FreeRDP_Settings_Keys_UInt32, UINT32) = NULL;
	if (!f) f = (BOOL(*)(rdpSettings*, FreeRDP_Settings_Keys_UInt32, UINT32))frd("freerdp_settings_set_uint32");
	if (!f) return FALSE;
	return f(settings, id, value);
}

BOOL frd_settings_set_bool(rdpSettings* settings, FreeRDP_Settings_Keys_Bool id, BOOL value)
{
	static BOOL (*f)(rdpSettings*, FreeRDP_Settings_Keys_Bool, BOOL) = NULL;
	if (!f) f = (BOOL(*)(rdpSettings*, FreeRDP_Settings_Keys_Bool, BOOL))frd("freerdp_settings_set_bool");
	if (!f) return FALSE;
	return f(settings, id, value);
}

/* gdi */
BOOL frd_gdi_init(freerdp* instance, UINT32 format)
{ FRD_DECL(BOOL, gdi_init, (freerdp*, UINT32), (instance, format)); }

/* input */
BOOL frd_input_send_mouse(rdpInput* input, UINT16 flags, UINT16 x, UINT16 y)
{
	static BOOL (*f)(rdpInput*, UINT16, UINT16, UINT16) = NULL;
	if (!f) f = (BOOL(*)(rdpInput*, UINT16, UINT16, UINT16))frd("freerdp_input_send_mouse_event");
	if (!f) return FALSE;
	return f(input, flags, x, y);
}

BOOL frd_input_send_key(rdpInput* input, UINT16 flags, UINT8 code)
{
	static BOOL (*f)(rdpInput*, UINT16, UINT8) = NULL;
	if (!f) f = (BOOL(*)(rdpInput*, UINT16, UINT8))frd("freerdp_input_send_keyboard_event");
	if (!f) return FALSE;
	return f(input, flags, code);
}

/* winpr synch (for WaitForMultipleObjects) */
#ifndef WAIT_FOR_MULTIPLE_OBJECTS_DEFINED
#define WAIT_FOR_MULTIPLE_OBJECTS_DEFINED
/* WaitForMultipleObjects is in libc on musl — just declare it */
#include <sys/wait.h>
extern DWORD WaitForMultipleObjects(DWORD nCount, const HANDLE* pHandles, BOOL bWaitAll, DWORD dwMilliseconds);
#endif

#endif /* FREERDP_FWD_H */
