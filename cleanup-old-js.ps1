# Removes the old JavaScript files that were converted to TypeScript.
# Run once from the project folder:   powershell -ExecutionPolicy Bypass -File .\cleanup-old-js.ps1
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$old = @(
  'server\index.js',
  'server\src\config.js', 'server\src\presence.js', 'server\src\server.js', 'server\src\socket.js',
  'server\src\middleware\auth.js',
  'server\src\models\Conversation.js', 'server\src\models\Message.js', 'server\src\models\Otp.js', 'server\src\models\User.js',
  'server\src\routes\auth.js', 'server\src\routes\conversations.js', 'server\src\routes\uploads.js', 'server\src\routes\users.js',
  'server\src\services\identifier.js', 'server\src\services\otp.js', 'server\src\services\serialize.js', 'server\src\services\storage.js',
  'client\vite.config.js', 'client\eslint.config.js',
  'client\src\App.jsx', 'client\src\App.css', 'client\src\main.jsx', 'client\src\api.js',
  'client\src\components\Avatar.jsx', 'client\src\components\ChatApp.jsx', 'client\src\components\ChatWindow.jsx',
  'client\src\components\ImageViewer.jsx', 'client\src\components\Login.jsx', 'client\src\components\Modal.jsx',
  'client\src\components\NewChatDialog.jsx', 'client\src\components\ProfileForm.jsx', 'client\src\components\Sidebar.jsx',
  'client\src\components\VideoRoom.jsx'
)

foreach ($f in $old) {
  if (Test-Path $f) { Remove-Item $f; Write-Host "removed $f" }
}

# Old build output – rebuilt by "npm run build" in client/
if (Test-Path 'client\dist') { Remove-Item 'client\dist' -Recurse -Force; Write-Host 'removed client\dist' }

Write-Host "`nDone. Now run 'npm install' in both server\ and client\."
