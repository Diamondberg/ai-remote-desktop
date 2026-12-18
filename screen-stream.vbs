Option Explicit
Dim shell, fs, root, exe, command
Set shell = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
root = fs.GetParentFolderName(WScript.ScriptFullName)
exe = Chr(34) & fs.BuildPath(root, "ffmpeg.exe") & Chr(34)
shell.CurrentDirectory = root
command = exe & " -hide_banner -loglevel warning -nostdin -f gdigrab -framerate 30 -i desktop" _
    & " -an -vf scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2" _
    & " -pix_fmt yuv420p -c:v libx264 -preset ultrafast -tune zerolatency -profile:v baseline" _
    & " -level:v 3.1 -g 15 -sc_threshold 0 -b:v 2200k -maxrate 3000k -bufsize 600k" _
    & " -movflags +empty_moov+default_base_moof+frag_keyframe -flush_packets 1 -f mp4" _
    & " tcp://127.0.0.1:18791?listen=1&listen_timeout=8000"
shell.Environment("PROCESS")("FFREPORT") = "file=video-error.log:level=24"
shell.Run command & " -report", 0, True
