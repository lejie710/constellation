"""What a measurement was taken on. For evidence files only, never for an output of the build."""

import platform


def processor_family(machine: str) -> str:
    """The processor family by a neutral name, the same on every maker's machine.

    Operating systems name the 64-bit family of desktop processors after one
    maker or another. Evidence names it ``x86-64`` whatever the system calls
    it, and the other common family ``arm64``.
    """
    name = machine.lower()
    if name.startswith(("arm", "aarch")):
        return "arm64" if "64" in name else name
    if "64" in name:
        return "x86-64"
    return name


def system_name() -> str:
    return f"{platform.system()} {platform.release()}, {processor_family(platform.machine())}"
