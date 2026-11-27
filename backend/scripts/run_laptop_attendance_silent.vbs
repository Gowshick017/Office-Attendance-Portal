Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
scriptDir = fso.GetParentFolderName(WScript.ScriptFullName)
backendDir = fso.GetParentFolderName(scriptDir)

pythonwExe = ""
venvPythonw = backendDir & "\.venv\Scripts\pythonw.exe"
localPythonw = WshShell.ExpandEnvironmentStrings("%LOCALAPPDATA%\Programs\Python\Python310\pythonw.exe")

If fso.FileExists(venvPythonw) Then
    pythonwExe = venvPythonw
ElseIf fso.FileExists(localPythonw) Then
    pythonwExe = localPythonw
ElseIf fso.FileExists("C:\Python310\pythonw.exe") Then
    pythonwExe = "C:\Python310\pythonw.exe"
Else
    pythonwExe = "pythonw.exe"
End If

scriptPy = scriptDir & "\laptop_startup_attendance.py"
WshShell.CurrentDirectory = backendDir

' Check config.json to see if HUD or silent mode is configured
modeArg = "--silent"
configFile = scriptDir & "\config.json"
If fso.FileExists(configFile) Then
    On Error Resume Next
    Set ts = fso.OpenTextFile(configFile, 1)
    If Not ts Is Nothing Then
        content = ts.ReadAll
        ts.Close
        If InStr(content, """mode"": ""hud""") > 0 Or InStr(content, """mode"":""hud""") > 0 Then
            modeArg = "--gui"
        End If
    End If
    On Error GoTo 0
End If

' Run hidden (0) so no console window ever appears
WshShell.Run """" & pythonwExe & """ """ & scriptPy & """ " & modeArg, 0, False
