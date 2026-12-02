#include "win.h"
#include "bundle-build.h"

static const WCHAR appTitle[] = u"墨页 · Markdown 编辑器";
static const WCHAR className[] = u"MoyeEditorDesktop";
static const WCHAR localHost[] = u"moye-editor.example";
static const WCHAR localOrigin[] = u"https://moye-editor.example/";
static const WCHAR editorURL[] = u"https://moye-editor.example/index.html";
static const WCHAR webviewDownload[] = u"https://developer.microsoft.com/microsoft-edge/webview2/#download-section";

static WCHAR desktopRoot[PATH_CAP], appDirectory[PATH_CAP], siteDirectory[PATH_CAP];
static WCHAR profileDirectory[PATH_CAP], filePath[PATH_CAP], temporaryPath[PATH_CAP];
static unsigned char compareBuffer[4096];
static HWND mainWindow;
static void *controller, *webview;
static BOOL closing;
static const char buildInfo[] __attribute__((used)) = "Moye editor source " MOYE_SOURCE_REVISION;
extern const unsigned char bundle_start[] __attribute__((visibility("hidden")));
extern const unsigned char bundle_end[] __attribute__((visibility("hidden")));

typedef HRESULT (*ComGet)(void *, void *);
typedef HRESULT (*ComSetBool)(void *, BOOL);
typedef HRESULT (*ComString)(void *, const WCHAR *);
typedef HRESULT (*ComCall)(void *);
typedef HRESULT (*ComQuery)(void *, const GUID *, void **);
typedef HRESULT (*ComRegister)(void *, void *, int64_t *);
typedef HRESULT (*CreateEnvironment)(const WCHAR *, const WCHAR *, void *, void *);
typedef HRESULT (*GetRuntimeVersion)(const WCHAR *, WCHAR **);

enum {
    WV_GET_SETTINGS = 3, WV_NAVIGATE = 5, WV_ADD_NAVIGATION_STARTING = 7,
    WV_POST_MESSAGE_STRING = 33, WV_ADD_WEB_MESSAGE_RECEIVED = 34, WV_ADD_NEW_WINDOW_REQUESTED = 44,
    WV_SET_VIRTUAL_HOST_MAPPING = 71,
    CONTROLLER_PUT_VISIBLE = 4, CONTROLLER_PUT_BOUNDS = 6, CONTROLLER_MOVE_FOCUS = 12,
    CONTROLLER_NOTIFY_PARENT_MOVED = 23, CONTROLLER_CLOSE = 24, CONTROLLER_GET_CORE = 25,
    ENV_CREATE_CONTROLLER = 3,
};

size_t wlen(const WCHAR *value) {
    size_t result = 0;
    while (value[result]) result++;
    return result;
}

BOOL prefix_w(const WCHAR *value, const WCHAR *prefix) {
    while (*prefix) if (*value++ != *prefix++) return FALSE;
    return TRUE;
}

static BOOL join_path(WCHAR *out, const WCHAR *parent, const WCHAR *name) {
    const size_t left = wlen(parent), right = wlen(name);
    if (left + right + 2 >= PATH_CAP) return FALSE;
    for (size_t i = 0; i < left; i++) out[i] = parent[i];
    out[left] = '\\';
    for (size_t i = 0; i <= right; i++) out[left + 1 + i] = name[i];
    return TRUE;
}

static BOOL ensure_directory(const WCHAR *path) {
    if (CreateDirectoryW(path, NULL)) return TRUE;
    const DWORD attrs = GetFileAttributesW(path);
    return attrs != UINT32_MAX && (attrs & 0x10) != 0;
}

static uint32_t read_u32(const unsigned char *value) {
    return (uint32_t)value[0] | (uint32_t)value[1] << 8 | (uint32_t)value[2] << 16 | (uint32_t)value[3] << 24;
}

static BOOL same_file(const WCHAR *path, const unsigned char *source, DWORD size) {
    WIN32_FILE_ATTRIBUTE_DATA info;
    if (!GetFileAttributesExW(path, 0, &info) || info.sizeHigh || info.sizeLow != size) return FALSE;
    const HANDLE input = CreateFileW(path, 0x80000000, 7, NULL, 3, 0x80, NULL);
    if (input == WIN_INVALID_HANDLE) return FALSE;
    BOOL equal = TRUE;
    for (DWORD offset = 0; offset < size;) {
        const DWORD remain = size - offset;
        const DWORD block = remain > sizeof(compareBuffer) ? sizeof(compareBuffer) : remain;
        DWORD got = 0;
        if (!ReadFile(input, compareBuffer, block, &got, NULL) || got != block) {
            equal = FALSE;
            break;
        }
        for (DWORD i = 0; i < block; i++) {
            if (compareBuffer[i] != source[offset + i]) {
                equal = FALSE;
                break;
            }
        }
        if (!equal) break;
        offset += block;
    }
    CloseHandle(input);
    return equal;
}

static BOOL prepare_file_path(const unsigned char *name, uint32_t length) {
    size_t cursor = wlen(appDirectory);
    if (cursor + length + 8 >= PATH_CAP) return FALSE;
    for (size_t i = 0; i < cursor; i++) filePath[i] = appDirectory[i];
    filePath[cursor++] = '\\';
    uint32_t component = 0;
    for (uint32_t i = 0; i < length; i++) {
        const unsigned char character = name[i];
        if (character == '/') {
            if (i == component || (name[component] == '.' && i - component < 3)) return FALSE;
            filePath[cursor] = 0;
            if (!ensure_directory(filePath)) return FALSE;
            filePath[cursor++] = '\\';
            component = i + 1;
        } else if ((character >= 'a' && character <= 'z') || (character >= 'A' && character <= 'Z') ||
                   (character >= '0' && character <= '9') || character == '.' || character == '-' || character == '_') {
            filePath[cursor++] = (WCHAR)character;
        } else return FALSE;
    }
    if (length == component || (name[component] == '.' && length - component < 3)) return FALSE;
    filePath[cursor] = 0;
    for (size_t i = 0; i < cursor; i++) temporaryPath[i] = filePath[i];
    const WCHAR suffix[] = u".new";
    for (size_t i = 0; i < sizeof(suffix) / sizeof(suffix[0]); i++) temporaryPath[cursor + i] = suffix[i];
    return TRUE;
}

static BOOL unpack_resources(void) {
    const unsigned char *cursor = bundle_start;
    const char signature[] = "MOYEAPP1";
    if (bundle_end - cursor < 12) return FALSE;
    for (size_t i = 0; i < sizeof(signature) - 1; i++) if (cursor[i] != (unsigned char)signature[i]) return FALSE;
    const uint32_t count = read_u32(cursor + 8);
    cursor += 12;
    for (uint32_t index = 0; index < count; index++) {
        if (bundle_end - cursor < 8) return FALSE;
        const uint32_t pathLength = read_u32(cursor), size = read_u32(cursor + 4);
        cursor += 8;
        if (!pathLength || (uint64_t)pathLength + size > (uint64_t)(bundle_end - cursor) ||
            !prepare_file_path(cursor, pathLength)) return FALSE;
        cursor += pathLength;
        if (!same_file(filePath, cursor, size)) {
            const HANDLE output = CreateFileW(temporaryPath, 0x40000000, 0, NULL, 2, 0x80, NULL);
            if (output == WIN_INVALID_HANDLE) return FALSE;
            DWORD written = 0;
            const BOOL complete = WriteFile(output, cursor, size, &written, NULL) && written == size;
            CloseHandle(output);
            if (!complete || !MoveFileExW(temporaryPath, filePath, 1 | 8)) {
                DeleteFileW(temporaryPath);
                return FALSE;
            }
        }
        cursor += size;
    }
    return cursor == bundle_end;
}

static BOOL prepare_local_folders(void) {
    const DWORD result = GetEnvironmentVariableW(u"LOCALAPPDATA", temporaryPath, PATH_CAP);
    return result > 0 && result < PATH_CAP &&
        join_path(desktopRoot, temporaryPath, u"MoyeEditor") && ensure_directory(desktopRoot) &&
        join_path(appDirectory, desktopRoot, MOYE_BUNDLE_TAG) && ensure_directory(appDirectory) &&
        join_path(profileDirectory, desktopRoot, u"Profile") && ensure_directory(profileDirectory) &&
        join_path(siteDirectory, appDirectory, u"site") && unpack_resources();
}

static void show_error(const WCHAR *message) {
    MessageBoxW(mainWindow, message, appTitle, 0x10);
}

static void fail_window(const WCHAR *message) {
    if (closing) return;
    show_error(message);
    if (mainWindow) PostMessageW(mainWindow, 0x0010, 0, 0);
}

static void resize_webview(void) {
    RECT area;
    if (controller && !closing && GetClientRect(mainWindow, &area)) {
        COM(HRESULT (*)(void *, RECT), controller, CONTROLLER_PUT_BOUNDS)(controller, area);
    }
}

typedef struct {
    const void **vtable;
    const GUID *iid;
    volatile LONG refs;
} Handler;
static const GUID iidUnknown = {0, 0, 0, {0xC0, 0, 0, 0, 0, 0, 0, 0x46}};
static const GUID iidEnvironment = {0x4E8A3389, 0xC9D8, 0x4BD2, {0xB6, 0xB5, 0x12, 0x4F, 0xEE, 0x6C, 0xC1, 0x4D}};
static const GUID iidController = {0x6C4819F3, 0xC9B7, 0x4260, {0x81, 0x27, 0xC9, 0xF5, 0xBD, 0xE7, 0xF6, 0x8C}};
static const GUID iidWebView3 = {0xA0D6DF20, 0x3B92, 0x416D, {0xAA, 0x0C, 0x43, 0x7A, 0x9C, 0x72, 0x78, 0x57}};
static const GUID iidWebMessage = {0x57213F19, 0x00E6, 0x49FA, {0x8E, 0x07, 0x89, 0x8E, 0xA0, 0x1E, 0xCB, 0xD2}};
static const GUID iidNavStart = {0x9ADBE429, 0xF36D, 0x432B, {0x9D, 0xDC, 0xF8, 0x88, 0x1F, 0xBD, 0x76, 0xE3}};
static const GUID iidNewWindow = {0xD4C185FE, 0xC81C, 0x4989, {0x97, 0xAF, 0x2D, 0x3F, 0xA7, 0xAB, 0x56, 0x51}};

static BOOL same_iid(const GUID *first, const GUID *second) {
    const unsigned char *a = (const unsigned char *)first, *b = (const unsigned char *)second;
    for (size_t i = 0; i < sizeof(GUID); i++) if (a[i] != b[i]) return FALSE;
    return TRUE;
}

static uint32_t add_ref(Handler *handler) { return (uint32_t)__atomic_add_fetch(&handler->refs, 1, __ATOMIC_RELAXED); }
static uint32_t release(Handler *handler) { return (uint32_t)__atomic_sub_fetch(&handler->refs, 1, __ATOMIC_RELAXED); }

static HRESULT query(Handler *handler, const GUID *iid, void **output) {
    if (!iid || !output) return (HRESULT)0x80004003;
    *output = NULL;
    if (!same_iid(iid, &iidUnknown) && !same_iid(iid, handler->iid)) return (HRESULT)0x80004002;
    *output = handler;
    add_ref(handler);
    return 0;
}

#define HANDLER(name, callback, iface) \
    static const void *name ## Methods[] = { (const void *)query, (const void *)add_ref, (const void *)release, (const void *)(callback) }; \
    static Handler name = { name ## Methods, &(iface), 1 }

static BOOL number_line(const WCHAR **cursor, uint32_t *value) {
    const WCHAR *p = *cursor;
    uint32_t number = 0;
    if (*p < '0' || *p > '9') return FALSE;
    while (*p >= '0' && *p <= '9') {
        const uint32_t digit = *p++ - '0';
        if (number > (UINT32_MAX - digit) / 10) return FALSE;
        number = number * 10 + digit;
    }
    if (*p != '\n') return FALSE;
    *cursor = p + 1;
    *value = number;
    return TRUE;
}

static void acknowledge(void *sender, uint32_t id, BOOL copied) {
    WCHAR response[38];
    const WCHAR prefix[] = u"MOYE-ACK ";
    size_t offset = 0;
    while (prefix[offset]) {
        response[offset] = prefix[offset];
        offset++;
    }
    WCHAR digits[10];
    size_t nchars = 0;
    do { digits[nchars++] = (WCHAR)('0' + id % 10); id /= 10; } while (id);
    while (nchars) response[offset++] = digits[--nchars];
    response[offset++] = ' ';
    response[offset++] = copied ? '1' : '0';
    response[offset] = 0;
    COM(ComString, sender, WV_POST_MESSAGE_STRING)(sender, response);
}

static HRESULT receive_message(Handler *unused, void *sender, void *args) {
    (void)unused;
    WCHAR *origin = NULL, *message = NULL;
    if (closing || !args || !sender) return 0;
    const HRESULT readSource = COM(ComGet, args, 3)(args, &origin);
    const BOOL trusted = !FAILED(readSource) && origin && prefix_w(origin, localOrigin);
    CoTaskMemFree(origin);
    if (!trusted || FAILED(COM(ComGet, args, 5)(args, &message)) || !message) return 0;
    const WCHAR prefix[] = u"MOYE-COPY ";
    if (prefix_w(message, prefix)) {
        const WCHAR *body = message + wlen(prefix);
        uint32_t id, htmlUnits;
        if (number_line(&body, &id) && number_line(&body, &htmlUnits)) {
            const size_t units = wlen(body);
            const BOOL copied = units <= 32 * 1024 * 1024 && htmlUnits <= units &&
                write_moye_clipboard(mainWindow, body, htmlUnits, body + htmlUnits);
            acknowledge(sender, id, copied);
        }
    }
    CoTaskMemFree(message);
    return 0;
}

static void open_external(const WCHAR *url) {
    if (prefix_w(url, u"https://") || prefix_w(url, u"http://") ||
        prefix_w(url, u"mailto:") || prefix_w(url, u"tel:")) {
        ShellExecuteW(mainWindow, u"open", url, NULL, NULL, 1);
    }
}

static HRESULT navigation_start(Handler *unused, void *sender, void *args) {
    (void)unused;
    (void)sender;
    WCHAR *url = NULL;
    if (!args || FAILED(COM(ComGet, args, 3)(args, &url)) || !url) return 0;
    if (!prefix_w(url, localOrigin) && !prefix_w(url, u"blob:https://moye-editor.example/") &&
        !prefix_w(url, u"about:blank")) {
        BOOL user = FALSE;
        COM(ComGet, args, 4)(args, &user);
        COM(ComSetBool, args, 8)(args, TRUE);
        if (user) open_external(url);
    }
    CoTaskMemFree(url);
    return 0;
}

static HRESULT new_window(Handler *unused, void *sender, void *args) {
    (void)unused;
    (void)sender;
    WCHAR *url = NULL;
    BOOL user = FALSE;
    if (!args) return 0;
    COM(ComSetBool, args, 6)(args, TRUE);
    COM(ComGet, args, 8)(args, &user);
    if (user && !FAILED(COM(ComGet, args, 3)(args, &url)) && url && !prefix_w(url, localOrigin)) {
        open_external(url);
    }
    CoTaskMemFree(url);
    return 0;
}

HANDLER(messageHandler, receive_message, iidWebMessage);
HANDLER(navigationHandler, navigation_start, iidNavStart);
HANDLER(popupHandler, new_window, iidNewWindow);

static HRESULT controller_complete(Handler *unused, HRESULT result, void *created) {
    (void)unused;
    if (closing) return 0;
    if (FAILED(result) || !created) {
        fail_window(u"无法创建墨页窗口，请检查 Microsoft Edge WebView2 Runtime。");
        return 0;
    }
    controller = created;
    COM(ComCall, controller, 1)(controller);
    if (FAILED(COM(ComGet, controller, CONTROLLER_GET_CORE)(controller, &webview)) || !webview) {
        fail_window(u"未能初始化内置编辑器。");
        return 0;
    }
    void *view3 = NULL;
    HRESULT status = COM(ComQuery, webview, 0)(webview, &iidWebView3, &view3);
    if (!FAILED(status) && view3) {
        status = COM(HRESULT (*)(void *, const WCHAR *, const WCHAR *, int), view3, WV_SET_VIRTUAL_HOST_MAPPING)(
            view3, localHost, siteDirectory, 0);
        COM(ComCall, view3, 2)(view3);
    }
    if (FAILED(status) || !view3) {
        fail_window(u"当前的 WebView2 Runtime 无法加载本地资源，请通过 Microsoft 更新 WebView2。");
        return 0;
    }
    void *settings = NULL;
    if (!FAILED(COM(ComGet, webview, WV_GET_SETTINGS)(webview, &settings)) && settings) {
        COM(ComSetBool, settings, 10)(settings, FALSE);
        COM(ComSetBool, settings, 12)(settings, FALSE);
        COM(ComSetBool, settings, 16)(settings, FALSE);
        COM(ComCall, settings, 2)(settings);
    }
    int64_t token;
    COM(ComRegister, webview, WV_ADD_WEB_MESSAGE_RECEIVED)(webview, &messageHandler, &token);
    COM(ComRegister, webview, WV_ADD_NAVIGATION_STARTING)(webview, &navigationHandler, &token);
    COM(ComRegister, webview, WV_ADD_NEW_WINDOW_REQUESTED)(webview, &popupHandler, &token);
    resize_webview();
    COM(ComSetBool, controller, CONTROLLER_PUT_VISIBLE)(controller, TRUE);
    if (FAILED(COM(ComString, webview, WV_NAVIGATE)(webview, editorURL))) {
        fail_window(u"无法打开墨页的本地页面。");
    }
    return 0;
}
HANDLER(controllerHandler, controller_complete, iidController);

static HRESULT environment_complete(Handler *unused, HRESULT result, void *environment) {
    (void)unused;
    if (closing) return 0;
    if (FAILED(result) || !environment) {
        fail_window(u"WebView2 无法启动。请检查运行时和墨页数据目录的写入权限。");
        return 0;
    }
    const HRESULT start = COM(HRESULT (*)(void *, HWND, Handler *), environment, ENV_CREATE_CONTROLLER)(
        environment, mainWindow, &controllerHandler);
    if (FAILED(start)) fail_window(u"WebView2 无法创建编辑窗口。");
    return 0;
}
HANDLER(environmentHandler, environment_complete, iidEnvironment);

static LRESULT window_proc(HWND window, UINT message, WPARAM wp, LPARAM lp) {
    switch (message) {
    case 0x0005:
        resize_webview();
        return 0;
    case 0x0003:
        if (controller && !closing) COM(ComCall, controller, CONTROLLER_NOTIFY_PARENT_MOVED)(controller);
        break;
    case 0x0007:
        if (controller && !closing) COM(HRESULT (*)(void *, int), controller, CONTROLLER_MOVE_FOCUS)(controller, 0);
        break;
    case 0x02E0: {
        const RECT *target = (const RECT *)lp;
        SetWindowPos(window, NULL, target->left, target->top, target->right - target->left, target->bottom - target->top, 0x14);
        return 0;
    }
    case 0x0010:
        closing = TRUE;
        if (controller) COM(ComCall, controller, CONTROLLER_CLOSE)(controller);
        DestroyWindow(window);
        return 0;
    case 0x0002:
        closing = TRUE;
        mainWindow = NULL;
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(window, message, wp, lp);
}

static BOOL create_window(void) {
    const HMODULE module = GetModuleHandleW(NULL);
    const HANDLE appIcon = LoadIconW(module, IDRESOURCE(101));
    const WNDCLASSEXW cls = {
        sizeof(WNDCLASSEXW), 0, window_proc, 0, 0, module,
        appIcon ? appIcon : LoadIconW(NULL, IDRESOURCE(32512)),
        LoadCursorW(NULL, IDRESOURCE(32512)), GetSysColorBrush(5),
        NULL, className, appIcon
    };
    if (!RegisterClassExW(&cls)) return FALSE;
    const int screenWidth = GetSystemMetrics(0);
    const int screenHeight = GetSystemMetrics(1);
    const int width = screenWidth >= 1400 ? 1280 : screenWidth > 540 ? screenWidth - 54 : 850;
    const int height = screenHeight >= 970 ? 880 : screenHeight > 430 ? screenHeight - 75 : 620;
    mainWindow = CreateWindowExW(0, className, appTitle, 0x02CF0000,
        screenWidth > width ? (screenWidth - width) / 2 : (int)0x80000000,
        screenHeight > height ? (screenHeight - height) / 2 : (int)0x80000000,
        width, height, NULL, NULL, module, NULL);
    if (!mainWindow) return FALSE;
    ShowWindow(mainWindow, 1);
    UpdateWindow(mainWindow);
    return TRUE;
}

void entry(void) {
    const HANDLE single = CreateMutexW(NULL, FALSE, u"Local\\MoyeEditorDesktop");
    const DWORD instanceState = GetLastError();
    if (!single) {
        show_error(u"无法启动墨页。");
        ExitProcess(1);
    }
    if (instanceState == 183) {
        HWND existing = FindWindowW(className, NULL);
        if (existing) {
            ShowWindow(existing, 9);
            SetForegroundWindow(existing);
        }
        CloseHandle(single);
        ExitProcess(0);
    }
    if (!prepare_local_folders() || !join_path(filePath, appDirectory, u"native\\WebView2Loader.dll")) {
        show_error(u"无法写入墨页数据目录，通常位于 %LOCALAPPDATA%\\MoyeEditor。请检查剩余空间和当前账户的写入权限。");
        ExitProcess(1);
    }
    const HMODULE loader = LoadLibraryExW(filePath, NULL, 0x800 | 0x100);
    if (!loader) {
        show_error(u"无法加载 WebView2 组件。此版本需要 64 位 Windows。");
        ExitProcess(1);
    }
    const GetRuntimeVersion getVersion = (GetRuntimeVersion)GetProcAddress(loader, "GetAvailableCoreWebView2BrowserVersionString");
    const CreateEnvironment create = (CreateEnvironment)GetProcAddress(loader, "CreateCoreWebView2EnvironmentWithOptions");
    if (!getVersion || !create) {
        show_error(u"WebView2 组件缺少启动接口。");
        ExitProcess(1);
    }
    WCHAR *version = NULL;
    const HRESULT detected = getVersion(NULL, &version);
    const BOOL available = !FAILED(detected) && version && version[0];
    CoTaskMemFree(version);
    if (!available) {
        const int open = MessageBoxW(NULL,
            u"此电脑需要 Microsoft Edge WebView2 Runtime。选择“是”打开微软的官方下载页，安装完成后再启动墨页。",
            appTitle, 0x24);
        if (open == 6) ShellExecuteW(NULL, u"open", webviewDownload, NULL, NULL, 1);
        ExitProcess(1);
    }
    if (FAILED(CoInitializeEx(NULL, 2))) {
        show_error(u"Windows 无法初始化墨页的图形接口。");
        ExitProcess(1);
    }
    if (!create_window()) {
        show_error(u"Windows 无法创建墨页的桌面窗口。");
        ExitProcess(1);
    }
    const HRESULT start = create(NULL, profileDirectory, NULL, &environmentHandler);
    if (FAILED(start)) fail_window(u"无法启动 WebView2。请确认 WebView2 Runtime 可用并且本机允许写入。");
    MSG message;
    while (GetMessageW(&message, NULL, 0, 0) > 0) {
        TranslateMessage(&message);
        DispatchMessageW(&message);
    }
    if (webview) COM(ComCall, webview, 2)(webview);
    if (controller) COM(ComCall, controller, 2)(controller);
    CoUninitialize();
    FreeLibrary(loader);
    CloseHandle(single);
    ExitProcess(0);
}
