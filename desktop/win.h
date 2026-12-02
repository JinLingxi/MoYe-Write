#ifndef MOYE_WIN_H
#define MOYE_WIN_H

#include <stddef.h>
#include <stdint.h>

typedef int32_t BOOL;
typedef int32_t HRESULT;
typedef int32_t LONG;
typedef uint32_t DWORD;
typedef uint32_t UINT;
typedef uint16_t WCHAR;
typedef void *HANDLE;
typedef HANDLE HWND;
typedef HANDLE HMODULE;
typedef intptr_t LRESULT;
typedef intptr_t LPARAM;
typedef uintptr_t WPARAM;
typedef LRESULT (*WndProc)(HWND, UINT, WPARAM, LPARAM);

typedef struct { LONG left, top, right, bottom; } RECT;
typedef struct { LONG x, y; } POINT;
typedef struct {
    HWND hwnd;
    UINT message;
    WPARAM wParam;
    LPARAM lParam;
    DWORD time;
    POINT pt;
    DWORD privateValue;
} MSG;
typedef struct {
    UINT size, style;
    WndProc proc;
    int extraClass, extraWindow;
    HMODULE module;
    HANDLE icon, cursor, background;
    const WCHAR *menuName, *className;
    HANDLE smallIcon;
} WNDCLASSEXW;
typedef struct {
    DWORD attributes;
    DWORD creation[2], access[2], write[2];
    DWORD sizeHigh, sizeLow;
} WIN32_FILE_ATTRIBUTE_DATA;
typedef struct {
    uint32_t data1;
    uint16_t data2, data3;
    uint8_t data4[8];
} GUID;

_Static_assert(sizeof(WCHAR) == sizeof(u""[0]), "Windows strings use UTF-16");
_Static_assert(sizeof(MSG) == 48, "Win32 MSG layout");
_Static_assert(sizeof(WNDCLASSEXW) == 80, "Win32 WNDCLASSEX layout");
_Static_assert(sizeof(RECT) == 16, "Win32 RECT layout");
_Static_assert(sizeof(GUID) == 16, "COM IID layout");

#define TRUE 1
#define FALSE 0
#define PATH_CAP 4096
#define FAILED(hr) ((HRESULT)(hr) < 0)
#define IDRESOURCE(id) ((const WCHAR *)(uintptr_t)(id))
#define WIN_INVALID_HANDLE ((HANDLE)(intptr_t)-1)
#define COM(type, object, slot) ((type)((*(void ***)(object))[slot]))

/* KERNEL32 */
void ExitProcess(UINT) __attribute__((noreturn));
DWORD GetLastError(void);
HMODULE GetModuleHandleW(const WCHAR *);
DWORD GetEnvironmentVariableW(const WCHAR *, WCHAR *, DWORD);
HANDLE CreateMutexW(void *, BOOL, const WCHAR *);
BOOL CloseHandle(HANDLE);
HMODULE LoadLibraryExW(const WCHAR *, HANDLE, DWORD);
void *GetProcAddress(HMODULE, const char *);
BOOL FreeLibrary(HMODULE);
BOOL CreateDirectoryW(const WCHAR *, void *);
DWORD GetFileAttributesW(const WCHAR *);
BOOL GetFileAttributesExW(const WCHAR *, int, WIN32_FILE_ATTRIBUTE_DATA *);
HANDLE CreateFileW(const WCHAR *, DWORD, DWORD, void *, DWORD, DWORD, HANDLE);
BOOL ReadFile(HANDLE, void *, DWORD, DWORD *, void *);
BOOL WriteFile(HANDLE, const void *, DWORD, DWORD *, void *);
BOOL MoveFileExW(const WCHAR *, const WCHAR *, DWORD);
BOOL DeleteFileW(const WCHAR *);
int WideCharToMultiByte(UINT, DWORD, const WCHAR *, int, char *, int, const char *, BOOL *);
HANDLE GlobalAlloc(UINT, size_t);
void *GlobalLock(HANDLE);
BOOL GlobalUnlock(HANDLE);
HANDLE GlobalFree(HANDLE);
LONG InterlockedIncrement(volatile LONG *);
LONG InterlockedDecrement(volatile LONG *);

/* USER32 */
uint16_t RegisterClassExW(const WNDCLASSEXW *);
HWND CreateWindowExW(DWORD, const WCHAR *, const WCHAR *, DWORD, int, int, int, int, HWND, HANDLE, HMODULE, void *);
LRESULT DefWindowProcW(HWND, UINT, WPARAM, LPARAM);
BOOL DestroyWindow(HWND);
void PostQuitMessage(int);
BOOL PostMessageW(HWND, UINT, WPARAM, LPARAM);
BOOL ShowWindow(HWND, int);
BOOL UpdateWindow(HWND);
BOOL GetClientRect(HWND, RECT *);
int GetSystemMetrics(int);
int GetMessageW(MSG *, HWND, UINT, UINT);
BOOL TranslateMessage(const MSG *);
LRESULT DispatchMessageW(const MSG *);
BOOL SetForegroundWindow(HWND);
HWND FindWindowW(const WCHAR *, const WCHAR *);
HANDLE LoadIconW(HMODULE, const WCHAR *);
HANDLE LoadCursorW(HMODULE, const WCHAR *);
HANDLE GetSysColorBrush(int);
int MessageBoxW(HWND, const WCHAR *, const WCHAR *, UINT);
BOOL SetWindowPos(HWND, HWND, int, int, int, int, UINT);
BOOL OpenClipboard(HWND);
BOOL EmptyClipboard(void);
BOOL CloseClipboard(void);
HANDLE SetClipboardData(UINT, HANDLE);
UINT RegisterClipboardFormatW(const WCHAR *);

/* COM and the system shell */
HRESULT CoInitializeEx(void *, DWORD);
void CoUninitialize(void);
void CoTaskMemFree(void *);
HANDLE ShellExecuteW(HWND, const WCHAR *, const WCHAR *, const WCHAR *, const WCHAR *, int);

size_t wlen(const WCHAR *value);
BOOL prefix_w(const WCHAR *value, const WCHAR *prefix);
BOOL write_moye_clipboard(HWND window, const WCHAR *html, uint32_t htmlUnits, const WCHAR *plain);

#endif
