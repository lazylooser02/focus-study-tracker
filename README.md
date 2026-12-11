# Focus & Study Tracker

A mobile-first focus timer and study-session tracker built with plain HTML, CSS, and JavaScript. It can be installed as a progressive web app and works offline after its first load.

## Personal setup

The app starts with no subjects, no study sessions, and zero-minute goals and timer durations. Add and change your own values in **Settings**:

- Set the focus-session length, optional break lengths, and daily study goal.
- Add and remove subjects.
- Add focus sessions with the timer or log study time manually.
- Review recent sessions and the last seven days of study time.

Tracker data is stored in this browser on this device. It is not uploaded to a server. Use the browser's data export or backup features before clearing site data or changing devices.

## Run locally

Serve this folder with any static web server, then open its local URL. For example:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. A static server is needed for the service worker and installable-app features.

## Publish

This is a static site and can be hosted on GitHub Pages or another static host. Publish the contents of the repository root.

When changing the app shell files, increment `CACHE_NAME` in `service-worker.js` so installed copies receive the update.
