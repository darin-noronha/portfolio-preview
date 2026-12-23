const musicMedia = {
  "cc": {
    "accent": "#176b69",
    "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/14/c6/4b/14c64bfa-8f5b-2a41-49ed-1fe95ed499c6/00731453497429.rgb.jpg/320x320bb.jpg",
    "clip": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/dd/7d/e3/dd7de323-5f9a-6bd3-9581-95a8bb8f7835/mzaf_13970251266906672723.plus.aac.ep.m4a"
  },
  "est": {
    "accent": "#a33469",
    "art": "https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/7c/18/80/7c188001-8f45-246b-a7d0-e33d2581d7d5/s06.iqhersce.jpg/320x320bb.jpg",
    "clip": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview115/v4/ee/54/6a/ee546a72-59b8-7944-cfb5-f48bc426a20c/mzaf_7752611492600870915.plus.aac.ep.m4a"
  },
  "gm": {
    "accent": "#725a45",
    "art": "https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/44/37/ff/4437ffa7-375d-dc2a-4a47-2ec6925caf98/196589205032.jpg/320x320bb.jpg",
    "clip": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/20/ec/27/20ec271a-ef4e-f027-19b7-47967a0df8ca/mzaf_8708313138594048178.plus.aac.ep.m4a"
  },
  "amy": {
    "accent": "#733457",
    "art": "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/ec/72/7d/ec727d2b-fd16-e9ac-141a-878c1d460e28/00602527920542.rgb.jpg/320x320bb.jpg",
    "clip": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/6e/72/9d/6e729d44-12db-3d54-046c-3ecfef21cd04/mzaf_7782775010019616711.plus.aac.ep.m4a"
  },
  "ah": {
    "accent": "#46505b",
    "art": "https://is1-ssl.mzstatic.com/image/thumb/Music/71/1e/de/mzi.ufinqyym.jpg/320x320bb.jpg",
    "clip": "https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview211/v4/8d/1a/ca/8d1aca68-0aa4-30bc-aa57-f38dcb84bdf1/mzaf_7833602673948184415.plus.aac.ep.m4a"
  }
};

const featuredTracks = [
  ['cc', 'The Things We Do for Love', '10cc', 'album/1440912379?i=1440912384'],
  ['est', 'Melancholy Melody', 'Esthero', 'album/73620252'],
  ['gm', 'Cowboys and Angels', 'George Michael', 'song/1625866902'],
  ['amy', 'Best Friends, Right?', 'Amy Winehouse', 'album/1440809772'],
  ['ah', 'It Never Rains in Southern California', 'Albert Hammond', 'song/385802012'],
].map(([id, title, artist, release]) => ({title, artist, release, ...musicMedia[id]}));
