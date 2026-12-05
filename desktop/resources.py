from pathlib import Path
from struct import pack, pack_into, unpack_from
from io import BytesIO
from PIL import Image
import json
import sys

build = Path("build")
manifest = b'''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
 <assemblyIdentity version="1.2.0.0" processorArchitecture="amd64" name="Moye.Editor" type="win32"/>
 <description>Moye Markdown Editor</description>
 <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
  <security><requestedPrivileges><requestedExecutionLevel level="asInvoker" uiAccess="false"/></requestedPrivileges></security>
 </trustInfo>
 <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
  <application><supportedOS Id="{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}"/></application>
 </compatibility>
 <application xmlns="urn:schemas-microsoft-com:asm.v3"><windowsSettings>
  <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware>
  <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2, PerMonitor</dpiAwareness>
  <longPathAware xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">true</longPathAware>
 </windowsSettings></application>
</assembly>'''

def padded(data):
    return data + b"\0" * (-len(data) % 4)

def wide(text):
    return (text + "\0").encode("utf-16le")

def block(key, value=b"", value_length=0, text=False, children=()):
    first = padded(pack("<HHH", 0, value_length, int(text)) + wide(key))
    content = first + value
    if children:
        content = padded(content) + b"".join(padded(child) for child in children)
    return pack("<H", len(content)) + content[2:]

def version():
    strings = {
        "FileDescription": "墨页 MoYe · 科学写作编辑器",
        "FileVersion": "1.2.0",
        "ProductName": "墨页 MoYe",
        "ProductVersion": "1.2.0",
        "OriginalFilename": "Moye-Windows-x64-v1.2.0.exe",
        "InternalName": "Moye",
    }
    entries = [block(key, wide(value), len(wide(value)) // 2, True) for key, value in strings.items()]
    string_table = block("080404b0", text=True, children=entries)
    string_info = block("StringFileInfo", text=True, children=(string_table,))
    translation = block("Translation", pack("<HH", 2052, 1200), 4)
    var_info = block("VarFileInfo", children=(translation,))
    fixed = pack("<13I", 0xFEEF04BD, 0x10000, 0x10002, 0, 0x10002, 0, 0x3F, 0, 0x40004, 1, 0, 0, 0)
    return block("VS_VERSION_INFO", fixed, len(fixed), children=(string_info, var_info))

def icon_resources():
    bitmap = Image.open(build / "icon.png").convert("RGBA")
    variants = (16, 24, 32, 48, 64, 256)
    group = bytearray(pack("<HHH", 0, 1, len(variants)))
    icons = {}
    for id, size in enumerate(variants, start=1):
        stream = BytesIO()
        bitmap.resize((size, size), Image.Resampling.LANCZOS).save(stream, format="PNG")
        data = stream.getvalue()
        icons[id] = data
        group.extend(pack("<BBBBHHIH", size % 256, size % 256, 0, 0, 1, 32, len(data), id))
    return {3: icons, 14: {101: bytes(group)}}

def build_section():
    dictionary = {**icon_resources(), 16: {1: version()}, 24: {1: manifest}}
    items = bytearray()
    pointers = []
    payloads = []
    def directory(entries):
        start = len(items)
        items.extend(pack("<IIHHHH", 0, 0, 0, 0, 0, len(entries)))
        items.extend(bytes(8 * len(entries)))
        for i, (identifier, value) in enumerate(sorted(entries.items())):
            if isinstance(value, dict):
                destination = directory(value) | 0x80000000
            else:
                destination = len(items)
                items.extend(pack("<IIII", 0, len(value), 0, 0))
                pointers.append(destination)
                payloads.append(value)
            pack_into("<II", items, start + 16 + 8 * i, identifier, destination)
        return start
    directory({kind: {identifier: {0: data} for identifier, data in paths.items()} for kind, paths in dictionary.items()})
    for pointer, data in zip(pointers, payloads):
        pack_into("<I", items, pointer, len(items))
        items.extend(padded(data))
    (build / "resource.bin").write_bytes(items)
    (build / "resource-offsets.json").write_text(json.dumps(pointers))

def patch_resource_addresses(file):
    exe = bytearray(file.read_bytes())
    pe = unpack_from("<I", exe, 0x3C)[0]
    section_count, optional_size = unpack_from("<H", exe, pe + 6)[0], unpack_from("<H", exe, pe + 20)[0]
    headers = pe + 24 + optional_size
    optional = pe + 24
    for i in range(section_count):
        header = headers + i * 40
        if exe[header:header+8].rstrip(b"\0") != b".rsrc":
            continue
        virtual_size, virtual_address, raw_size, raw_pointer = unpack_from("<IIII", exe, header + 8)
        for position in json.loads((build / "resource-offsets.json").read_text()):
            field = raw_pointer + position
            relative = unpack_from("<I", exe, field)[0]
            assert 0 < relative < virtual_size
            pack_into("<I", exe, field, virtual_address + relative)
        pack_into("<II", exe, optional + 112 + 16, virtual_address, virtual_size)
        break
    else:
        raise ValueError("Missing resource section")
    checksum = optional + 64
    pack_into("<I", exe, checksum, 0)
    total = 0
    for offset in range(0, len(exe) - 1, 2):
        total += unpack_from("<H", exe, offset)[0]
        total = (total & 0xFFFF) + (total >> 16)
    if len(exe) & 1:
        total += exe[-1]
    total = (total & 0xFFFF) + (total >> 16)
    pack_into("<I", exe, checksum, ((total & 0xFFFF) + len(exe)))
    file.write_bytes(exe)

if sys.argv[1] == "build":
    build_section()
else:
    patch_resource_addresses(Path(sys.argv[2]))
