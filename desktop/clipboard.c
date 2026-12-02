#include "win.h"

static const char formatHeader[] =
    "Version:1.0\r\n"
    "StartHTML:0000000000\r\n"
    "EndHTML:0000000000\r\n"
    "StartFragment:0000000000\r\n"
    "EndFragment:0000000000\r\n";
static const char htmlBegin[] =
    "<html><head><meta charset=\"utf-8\"></head><body><!--StartFragment-->";
static const char htmlEnd[] = "<!--EndFragment--></body></html>";

static void copy_bytes(char *destination, const char *source, size_t bytes) {
    for (size_t i = 0; i < bytes; i++) destination[i] = source[i];
}

static void set_html_offset(char *header, const char *label, size_t offset) {
    size_t labelLength = 0;
    while (label[labelLength]) labelLength++;
    for (size_t i = 0; i + labelLength + 10 < sizeof(formatHeader); i++) {
        size_t part = 0;
        while (part < labelLength && header[i + part] == label[part]) part++;
        if (part != labelLength) continue;
        size_t output = i + labelLength + 10;
        for (int digit = 0; digit < 10; digit++) {
            header[--output] = (char)('0' + offset % 10);
            offset /= 10;
        }
        return;
    }
}

static HANDLE clipboard_html(const WCHAR *html, uint32_t units) {
    const int utf8 = WideCharToMultiByte(65001, 0, html, (int)units, NULL, 0, NULL, NULL);
    if (utf8 <= 0) return NULL;
    const size_t startHtml = sizeof(formatHeader) - 1;
    const size_t startFragment = startHtml + sizeof(htmlBegin) - 1;
    const size_t endFragment = startFragment + (size_t)utf8;
    const size_t endHtml = endFragment + sizeof(htmlEnd) - 1;
    const HANDLE memory = GlobalAlloc(2, endHtml + 1);
    if (!memory) return NULL;
    char *output = GlobalLock(memory);
    if (!output) {
        GlobalFree(memory);
        return NULL;
    }
    copy_bytes(output, formatHeader, startHtml);
    set_html_offset(output, "StartHTML:", startHtml);
    set_html_offset(output, "EndHTML:", endHtml);
    set_html_offset(output, "StartFragment:", startFragment);
    set_html_offset(output, "EndFragment:", endFragment);
    copy_bytes(output + startHtml, htmlBegin, sizeof(htmlBegin) - 1);
    const int written = WideCharToMultiByte(65001, 0, html, (int)units, output + startFragment, utf8, NULL, NULL);
    copy_bytes(output + endFragment, htmlEnd, sizeof(htmlEnd));
    GlobalUnlock(memory);
    if (written == utf8) return memory;
    GlobalFree(memory);
    return NULL;
}

static HANDLE clipboard_text(const WCHAR *plain) {
    const size_t length = wlen(plain);
    size_t extra = 0;
    for (size_t i = 0; i < length; i++) if (plain[i] == '\n' && (!i || plain[i - 1] != '\r')) extra++;
    const HANDLE memory = GlobalAlloc(2, (length + extra + 1) * sizeof(WCHAR));
    if (!memory) return NULL;
    WCHAR *buffer = GlobalLock(memory);
    if (!buffer) {
        GlobalFree(memory);
        return NULL;
    }
    size_t written = 0;
    for (size_t i = 0; i < length; i++) {
        if (plain[i] == '\n' && (!i || plain[i - 1] != '\r')) buffer[written++] = '\r';
        buffer[written++] = plain[i];
    }
    buffer[written] = 0;
    GlobalUnlock(memory);
    return memory;
}

BOOL write_moye_clipboard(HWND window, const WCHAR *html, uint32_t htmlUnits, const WCHAR *plain) {
    HANDLE plainMemory = clipboard_text(plain);
    HANDLE htmlMemory = htmlUnits ? clipboard_html(html, htmlUnits) : NULL;
    const UINT htmlFormat = htmlUnits ? RegisterClipboardFormatW(u"HTML Format") : 0;
    BOOL complete = FALSE;
    if (plainMemory && (!htmlUnits || (htmlMemory && htmlFormat)) && OpenClipboard(window)) {
        if (EmptyClipboard()) {
            if (SetClipboardData(13, plainMemory)) plainMemory = NULL;
            if (htmlMemory && SetClipboardData(htmlFormat, htmlMemory)) htmlMemory = NULL;
            complete = !plainMemory && !htmlMemory;
        }
        CloseClipboard();
    }
    if (plainMemory) GlobalFree(plainMemory);
    if (htmlMemory) GlobalFree(htmlMemory);
    return complete;
}
