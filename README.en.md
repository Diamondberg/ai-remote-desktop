# AI Remote Desktop

[Русский](README.md)

Watch the screen of a Windows computer running a local AI agent. The capture is encoded as H.264 video at 720p and 30 frames per second, sent over SSH, and played in a browser on the viewer's computer. Opening the stream starts screen capture in the background without bringing up a console window.

This version supports viewing the primary display, pausing, and reconnecting automatically. Audio, remote mouse and keyboard control, and sending messages to the agent are outside the current feature set. Each viewer instance supports one active stream.

## Why we built it

We use Hermes as a local coding agent. The model runs on a separate computer with a GPU, while a person and a second AI assistant follow its progress together. As Hermes reads code, makes changes, and runs builds, we can see what it is doing, read its replies, and tell when it needs help.

The first task we monitored this way was adding a quote-selection feature to our fork of Hermes Desktop. Hermes ran on an MSI Raider, and we followed its work from another computer. Before that, we had to take and send screenshots manually. Our first viewer fetched still frames automatically, but repeatedly starting the capture brought up a console that got in the way. The current version captures the screen in the background and streams continuous video.

Our workflow looks like this:

1. A person gives Hermes a task and a working copy of the project.
2. Hermes explores the code, edits files, and runs checks on the computer hosting the model.
3. The person watches the stream. On request, a second assistant can inspect a current frame or independently check the changes and logs over SSH.
4. If Hermes gets stuck or misreads the task, the person can clarify it in the Hermes chat. The team can then verify the actual repository changes and build results.

The machine doing the work can stay at the desk while its progress is visible from another computer. Tailscale is an option for connecting from outside the local network. The video feed does not go to the model. When an assistant is asked to inspect the screen, it analyzes an individual frame.

## Requirements

- A Windows computer running OpenSSH Server, with an active desktop session for the user whose screen you want to watch. Use the same Windows account for installation and SSH.
- A Windows FFmpeg build with `gdigrab` and `libx264`.
- Node.js, an OpenSSH client, and a browser that supports H.264 playback through Media Source Extensions, such as Chrome or Edge, on the viewer's computer.
- Working SSH key authentication. Verify the server's host fingerprint through a trusted channel and add its host key to `known_hosts`. An entry for a nonstandard port usually uses the form `[HOST]:PORT`.

## 1. Install screen capture on the Windows computer

Extract the repository, open PowerShell in its directory, and run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File .\install-capture.ps1 -FFmpegPath 'C:\Tools\ffmpeg\bin\ffmpeg.exe'
```

The installer copies the scripts and the supplied FFmpeg executable into `%LOCALAPPDATA%\RaiderScreenStream` and registers the `RaiderScreenStream` task. It runs on demand in the user's interactive Windows session when someone opens the viewer.

## 2. Start the viewer on the other computer

From the repository directory, run the following command with your Windows computer's address, SSH port, and private key path:

```powershell
node .\screen-video.cjs user@192.168.1.10 22 "$env:USERPROFILE\.ssh\id_ed25519"
```

Pass a separate `known_hosts` file as an optional fourth argument. Keep the terminal open on the first run so you can see any connection errors. Open [http://127.0.0.1:8791/](http://127.0.0.1:8791/) **on the viewer's computer**.

The viewer listens only on `127.0.0.1:8791`. FFmpeg serves video on an internal Windows port, `127.0.0.1:18791`. No public HTTP port or SSH port forwarding is required. To connect over Tailscale, use the Windows computer's Tailscale address in the viewer command and verify that SSH works over that address. Direct phone viewing has not been tested with this version.

## Pausing and troubleshooting

Pause the stream or close the page to stop requesting video. Press `Ctrl+C` in the viewer terminal to shut the viewer down. If needed, stop capture on Windows:

```powershell
Stop-ScheduledTask -TaskName RaiderScreenStream
```

If video does not appear, check the SSH connection, make sure the Windows desktop session is active, and read `%LOCALAPPDATA%\RaiderScreenStream\video-error.log`. The person at the Windows computer can keep working while the stream is active. The viewer can see everything shown on the primary display, including notifications and open windows.

## How streaming works

`screen-stream.vbs` launches FFmpeg in the background. `screen-stream.ps1` relays fragmented MP4 through one SSH process. `screen-video.cjs` streams the data to the browser, which plays it through Media Source Extensions.
