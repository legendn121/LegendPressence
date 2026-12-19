# Legend Presence

Set your own Discord status ("Rich Presence") with a few clicks, with a blocky Minecraft-style look. Pick a profile like Minecraft, Poetry, Studying or Live on TikTok, and it shows on your Discord profile.

Made by Legend (LegendN121121@gmail.com).

## Download

Grab `Discord Status.exe` from the [Releases](../../releases) page and double-click it. No installer. It opens in its own window.

## What it does

- **Profiles**: make as many statuses as you want. Pick Playing, Listening to, Watching or Competing in, write two lines, add pictures, buttons and a timer.
- **Launcher detection**: when Prism Launcher, the Modrinth App or CurseForge is open, your status switches to "On Prism Launcher" (or whichever one) with its logo, and goes back to your old status when you close it.
- **Live preview**: see how your status will look before you turn it on.
- Closing the window keeps your status on. Use "Stop and close the app" in Settings to turn it off.

## First-time setup

1. Go to [discord.com/developers/applications](https://discord.com/developers/applications) and make a new application. Its name is what shows after "Playing".
2. Copy its Application ID into the app's Settings.
3. Optional: upload pictures under Rich Presence, then Art Assets, or just paste an https link to a picture.

The app only talks to the Discord app running on your PC. It never asks for your Discord token or password.

## If Windows blocks it

Windows may show "Windows protected your PC" because the app is new and not signed. Click "More info", then "Run anyway". The full code is right here if you want to check it first.

## Build it yourself

Needs Go 1.24 or newer.

```
GOOS=windows GOARCH=amd64 go build -ldflags "-s -w -H windowsgui" -o "Discord Status.exe" .
```

## License

MIT. The Outfit font is under the SIL Open Font License. Launcher logos belong to their projects and are loaded from their official pages.
