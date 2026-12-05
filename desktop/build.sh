#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build
python3 stage.py
cp ../dist/assets/moye-dream.png build/icon.png
python3 resources.py build
as --64 resources.s -o build/resources.o
deflib() {
    local library="$1"
    shift
    {
        printf 'LIBRARY %s.dll\nEXPORTS\n' "$library"
        printf '  %s\n' "$@"
    } > "build/$library.def"
    {
        printf '.text\n'
        for func in "$@"; do
            printf '.globl %s\n%s:\n  ret\n' "$func" "$func"
        done
    } > "build/$library-stubs.s"
    as --64 "build/$library-stubs.s" -o "build/$library-stubs.elf.o"
    objcopy -O pe-x86-64 "build/$library-stubs.elf.o" "build/$library-stubs.obj"
    ld -mi386pep --dll --entry 0 --no-insert-timestamp --out-implib "build/lib$library.a" \
        -o "build/$library.dll" "build/$library.def" "build/$library-stubs.obj"
}
deflib kernel32 ExitProcess GetLastError GetModuleHandleW GetEnvironmentVariableW CreateMutexW CloseHandle LoadLibraryExW \
    GetProcAddress FreeLibrary CreateDirectoryW GetFileAttributesW GetFileAttributesExW CreateFileW ReadFile WriteFile \
    MoveFileExW DeleteFileW WideCharToMultiByte GlobalAlloc GlobalLock GlobalUnlock GlobalFree
deflib user32 RegisterClassExW CreateWindowExW DefWindowProcW DestroyWindow PostQuitMessage PostMessageW ShowWindow UpdateWindow \
    GetClientRect GetSystemMetrics GetMessageW TranslateMessage DispatchMessageW SetForegroundWindow FindWindowW LoadIconW \
    LoadCursorW GetSysColorBrush MessageBoxW SetWindowPos OpenClipboard EmptyClipboard CloseClipboard SetClipboardData RegisterClipboardFormatW
deflib ole32 CoInitializeEx CoUninitialize CoTaskMemFree
deflib shell32 ShellExecuteW
cat > build/bundle.s <<'ASM'
.section .rdata,"a"
.balign 16
.globl bundle_start, bundle_end
.hidden bundle_start, bundle_end
bundle_start:
.incbin "bundle.bin"
bundle_end:
.section .note.GNU-stack,"",@progbits
ASM
as --64 build/bundle.s -o build/bundle.o
options=(-mabi=ms -maccumulate-outgoing-args -O2 -ffreestanding -fpie -fno-ident -fno-stack-protector
         -fno-asynchronous-unwind-tables -fno-unwind-tables -fno-jump-tables -Wall -Wextra -Werror)
gcc "${options[@]}" -c moye.c -o build/moye.o
gcc "${options[@]}" -c clipboard.c -o build/clipboard.o
ld -mi386pep --subsystem windows:6.0 --entry entry --dynamicbase --high-entropy-va --nxcompat --no-insert-timestamp \
   -o build/Moye-Windows-x64-v1.2.0.exe build/moye.o build/clipboard.o build/bundle.o build/resources.o \
   build/libkernel32.a build/libuser32.a build/libole32.a build/libshell32.a

python3 resources.py patch build/Moye-Windows-x64-v1.2.0.exe
