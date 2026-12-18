$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$task = 'RaiderScreenStream'
if ((Get-ScheduledTask -TaskName $task).State -ne 'Running') {
    Start-ScheduledTask -TaskName $task
}

$client = New-Object Net.Sockets.TcpClient
$deadline = (Get-Date).AddSeconds(7)
try {
    while (-not $client.Connected) {
        try {
            $client.Connect([Net.IPAddress]::Loopback, 18791)
        } catch [Net.Sockets.SocketException] {
            if ((Get-Date) -ge $deadline) { throw }
            $client.Dispose()
            $client = New-Object Net.Sockets.TcpClient
            Start-Sleep -Milliseconds 150
        }
    }
    $output = [Console]::OpenStandardOutput()
    $inputStream = [Console]::OpenStandardInput()
    $stream = $client.GetStream()
    $stream.ReadTimeout = 2000
    $buffer = New-Object byte[] 65536
    $heartbeat = New-Object byte[] 64
    $readHeartbeat = $inputStream.ReadAsync($heartbeat, 0, $heartbeat.Length)
    $lastHeartbeat = [Diagnostics.Stopwatch]::StartNew()
    while ($lastHeartbeat.Elapsed.TotalSeconds -lt 5) {
        if ($readHeartbeat.IsCompleted) {
            if ($readHeartbeat.GetAwaiter().GetResult() -eq 0) { break }
            $lastHeartbeat.Restart()
            $readHeartbeat = $inputStream.ReadAsync($heartbeat, 0, $heartbeat.Length)
        }
        try {
            $count = $stream.Read($buffer, 0, $buffer.Length)
        } catch [IO.IOException] {
            break
        }
        if ($count -eq 0) { break }
        $output.Write($buffer, 0, $count)
        $output.Flush()
    }
} finally {
    $client.Dispose()
}
