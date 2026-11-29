' Arranca el ayudante de Descargas+ YouTube sin ventana.
Set fso = CreateObject("Scripting.FileSystemObject")
aqui = fso.GetParentFolderName(WScript.ScriptFullName)
CreateObject("WScript.Shell").Run """" & aqui & "\.venv\Scripts\pythonw.exe"" """ & aqui & "\servidor.py""", 0, False
