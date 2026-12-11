# Run once WITH internet, from the project root:  powershell -ExecutionPolicy Bypass -File downloadPosters.ps1
$dir = "frontend/public/posters"
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$posters = @{
 1="bjiS5ipwxb9JFy3XRRN4OAilSeX"; 2="4tTrW9dXCByS5wt2pXVWb58zNjz"; 3="cOGtvhc6Ij9KvzM6jZsfQyg0B0O";
 4="5rhTDKUhPYvpdQIijFIs5VoWsON"; 5="ogwQOLbCfncjvBhFb5l0OmQH8KC"; 6="i7UyjfPio0VFHB9rBUZSFyhOoM8";
 7="Lr0Ng7Gg02RW1AyfYEL6P0WUvd";  8="sm47SAyj8oswBxqnO52fTg7j2nP"; 9="9fqCmsSFdQEdB8CmQgcJrYiq3Cp";
 10="uzv6R4NtD10XdSfSuqrQlTbq6kT"
}
foreach ($id in $posters.Keys) {
  Invoke-WebRequest "https://image.tmdb.org/t/p/w500/$($posters[$id]).jpg" -OutFile "$dir/$id.jpg"
  Write-Host "saved $id.jpg"
}