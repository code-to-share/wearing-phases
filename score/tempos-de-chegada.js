const TEMPOS_DE_CHEGADA = {
 "title": "for seismographs",
 "credit": "Earthquakes: USGS, 38 real quakes of one day · sounds: the scstd synth",
 "groups": 4,
 "effects": {
  "room": [
   {
    "type": "reverb",
    "decay": 6,
    "mix": 0.25
   }
  ],
  "ABCD": [
   {
    "type": "highpass",
    "frequency": 120
   }
  ]
 },
 "events": [
  {
   "at": "0:00.00",
   "groups": "room",
   "play": "scstd/nucleo.m4a",
   "level": 0.55,
   "fade": 20
  },
  {
   "at": "0:08.00",
   "groups": "ABCD",
   "play": "scstd/chao.m4a",
   "level": 0.12,
   "ratio": 1.002,
   "fade": 25
  },
  {
   "at": "0:40.00",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.2
  },
  {
   "at": "0:42.96",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.37,
   "ratio": 1.004
  },
  {
   "at": "0:43.92",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1.004
  },
  {
   "at": "0:45.33",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.36,
   "ratio": 1
  },
  {
   "at": "0:45.35",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.21,
   "ratio": 1.004
  },
  {
   "at": "0:45.36",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.21,
   "ratio": 1.004
  },
  {
   "at": "0:47.13",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1
  },
  {
   "at": "0:49.86",
   "groups": "D",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.21,
   "ratio": 1
  },
  {
   "at": "0:49.89",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.21,
   "ratio": 1
  },
  {
   "at": "1:04.92",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.29
  },
  {
   "at": "1:08.20",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.44,
   "ratio": 1.004
  },
  {
   "at": "1:08.33",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.32
  },
  {
   "at": "1:09.37",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.35,
   "ratio": 1.004
  },
  {
   "at": "1:09.81",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.32,
   "ratio": 1.004
  },
  {
   "at": "1:10.85",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.47,
   "ratio": 1
  },
  {
   "at": "1:12.25",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.42,
   "ratio": 1.004
  },
  {
   "at": "1:12.28",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.42,
   "ratio": 1.004
  },
  {
   "at": "1:13.02",
   "groups": "C",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.38,
   "ratio": 1
  },
  {
   "at": "1:13.57",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.3,
   "ratio": 1.004
  },
  {
   "at": "1:13.83",
   "groups": "A",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1
  },
  {
   "at": "1:15.47",
   "groups": "D",
   "play": "scstd/rupture-deep-m6.m4a",
   "loop": false,
   "level": 0.46,
   "ratio": 1.01
  },
  {
   "at": "1:15.53",
   "groups": "C",
   "play": "scstd/rupture-deep-m6.m4a",
   "loop": false,
   "level": 0.46,
   "ratio": 1.01
  },
  {
   "at": "1:17.98",
   "groups": "A",
   "play": "scstd/rupture-deep-m6.m4a",
   "loop": false,
   "level": 0.33,
   "ratio": 1.01
  },
  {
   "at": "1:34.06",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.15
  },
  {
   "at": "1:36.89",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1.004
  },
  {
   "at": "1:38.15",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.26,
   "ratio": 1.004
  },
  {
   "at": "1:39.16",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.29,
   "ratio": 1
  },
  {
   "at": "1:39.24",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.19,
   "ratio": 1.004
  },
  {
   "at": "1:41.25",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.27
  },
  {
   "at": "1:41.52",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.24,
   "ratio": 1
  },
  {
   "at": "1:43.59",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.18,
   "ratio": 1
  },
  {
   "at": "1:44.20",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.44,
   "ratio": 1.004
  },
  {
   "at": "1:45.15",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.38,
   "ratio": 1.004
  },
  {
   "at": "1:46.56",
   "groups": "A",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.47,
   "ratio": 1
  },
  {
   "at": "1:46.60",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.25,
   "ratio": 1.004
  },
  {
   "at": "1:46.61",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.25,
   "ratio": 1.004
  },
  {
   "at": "1:48.34",
   "groups": "C",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.41,
   "ratio": 1
  },
  {
   "at": "1:51.11",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1
  },
  {
   "at": "1:51.13",
   "groups": "B",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1
  },
  {
   "at": "1:53.08",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.27
  },
  {
   "at": "1:56.26",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.43,
   "ratio": 1.004
  },
  {
   "at": "1:57.37",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.29
  },
  {
   "at": "1:57.78",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.32,
   "ratio": 1.004
  },
  {
   "at": "1:57.94",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1.004
  },
  {
   "at": "1:58.13",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.29,
   "ratio": 1.004
  },
  {
   "at": "1:58.69",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.54,
   "ratio": 1.004
  },
  {
   "at": "1:58.81",
   "groups": "C",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.46,
   "ratio": 1
  },
  {
   "at": "1:59.73",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.58,
   "ratio": 1
  },
  {
   "at": "2:01.64",
   "groups": "A",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1
  },
  {
   "at": "2:01.93",
   "groups": "B",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.33,
   "ratio": 1
  },
  {
   "at": "2:02.32",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1
  },
  {
   "at": "2:05.39",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.15,
   "ratio": 1.004
  },
  {
   "at": "2:07.06",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.28
  },
  {
   "at": "2:09.84",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.46,
   "ratio": 1.004
  },
  {
   "at": "2:10.94",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.39,
   "ratio": 1.004
  },
  {
   "at": "2:11.50",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.35,
   "ratio": 1.004
  },
  {
   "at": "2:12.06",
   "groups": "A",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.5,
   "ratio": 1
  },
  {
   "at": "2:14.11",
   "groups": "B",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.42,
   "ratio": 1
  },
  {
   "at": "2:15.16",
   "groups": "C",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.37,
   "ratio": 1
  },
  {
   "at": "2:30.00",
   "groups": "room",
   "play": "scstd/manto.m4a",
   "level": 0.3,
   "fade": 30
  },
  {
   "at": "2:38.84",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.35
  },
  {
   "at": "2:38.84",
   "groups": "room",
   "play": "scstd/sub.m4a",
   "loop": false,
   "level": 0.83
  },
  {
   "at": "2:39.31",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.29
  },
  {
   "at": "2:40.40",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.61,
   "ratio": 1.004
  },
  {
   "at": "2:41.62",
   "groups": "B",
   "play": "scstd/rupture-m7.m4a",
   "loop": false,
   "level": 0.69,
   "ratio": 1.01
  },
  {
   "at": "2:42.08",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.47,
   "ratio": 1.004
  },
  {
   "at": "2:43.03",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.41,
   "ratio": 1.004
  },
  {
   "at": "2:43.11",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.42,
   "ratio": 1.004
  },
  {
   "at": "2:43.14",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.42,
   "ratio": 1.004
  },
  {
   "at": "2:43.73",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.36,
   "ratio": 1.004
  },
  {
   "at": "2:44.29",
   "groups": "A",
   "play": "scstd/rupture-deep-m6.m4a",
   "loop": false,
   "level": 0.51,
   "ratio": 1
  },
  {
   "at": "2:46.06",
   "groups": "B",
   "play": "scstd/rupture-deep-m6.m4a",
   "loop": false,
   "level": 0.44,
   "ratio": 1
  },
  {
   "at": "2:46.62",
   "groups": "C",
   "play": "scstd/rupture-m7.m4a",
   "loop": false,
   "level": 0.48,
   "ratio": 1.01
  },
  {
   "at": "2:46.67",
   "groups": "A",
   "play": "scstd/rupture-m7.m4a",
   "loop": false,
   "level": 0.47,
   "ratio": 1.01
  },
  {
   "at": "2:46.69",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.17,
   "ratio": 1.004
  },
  {
   "at": "2:47.14",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.15,
   "ratio": 1.004
  },
  {
   "at": "2:47.36",
   "groups": "C",
   "play": "scstd/rupture-deep-m6.m4a",
   "loop": false,
   "level": 0.38,
   "ratio": 1
  },
  {
   "at": "2:50.34",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.18
  },
  {
   "at": "2:53.03",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.35,
   "ratio": 1.004
  },
  {
   "at": "2:54.29",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.29,
   "ratio": 1.004
  },
  {
   "at": "2:55.17",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.33,
   "ratio": 1
  },
  {
   "at": "2:55.49",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.21,
   "ratio": 1.004
  },
  {
   "at": "2:56.76",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.27
  },
  {
   "at": "2:57.54",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1
  },
  {
   "at": "2:58.64",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.5,
   "ratio": 1.004
  },
  {
   "at": "2:59.79",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.2,
   "ratio": 1
  },
  {
   "at": "3:00.11",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.54,
   "ratio": 1
  },
  {
   "at": "3:02.47",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.21
  },
  {
   "at": "3:04.59",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.14,
   "ratio": 1.004
  },
  {
   "at": "3:04.62",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.14,
   "ratio": 1.004
  },
  {
   "at": "3:04.76",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.4,
   "ratio": 1.004
  },
  {
   "at": "3:05.99",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1.004
  },
  {
   "at": "3:06.57",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.4,
   "ratio": 1
  },
  {
   "at": "3:07.53",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.24,
   "ratio": 1.004
  },
  {
   "at": "3:08.83",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1
  },
  {
   "at": "3:11.74",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.24,
   "ratio": 1
  },
  {
   "at": "3:12.08",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.18
  },
  {
   "at": "3:12.70",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.19
  },
  {
   "at": "3:14.41",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.37,
   "ratio": 1.004
  },
  {
   "at": "3:14.97",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.35,
   "ratio": 1.004
  },
  {
   "at": "3:15.02",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.38,
   "ratio": 1.004
  },
  {
   "at": "3:15.66",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.35,
   "ratio": 1.004
  },
  {
   "at": "3:15.83",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.3,
   "ratio": 1.004
  },
  {
   "at": "3:16.26",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.36,
   "ratio": 1
  },
  {
   "at": "3:16.48",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1.004
  },
  {
   "at": "3:16.85",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.37,
   "ratio": 1
  },
  {
   "at": "3:17.29",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1
  },
  {
   "at": "3:18.03",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1
  },
  {
   "at": "3:18.89",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.29,
   "ratio": 1
  },
  {
   "at": "3:19.57",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.3,
   "ratio": 1
  },
  {
   "at": "3:20.00",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.11,
   "ratio": 1.004
  },
  {
   "at": "3:20.00",
   "groups": "ABCD",
   "ratio": 1.006,
   "glide": 60,
   "sound": "scstd/chao.m4a"
  },
  {
   "at": "3:20.62",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.11,
   "ratio": 1.004
  },
  {
   "at": "3:33.99",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.3
  },
  {
   "at": "3:37.29",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.44,
   "ratio": 1.004
  },
  {
   "at": "3:38.44",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.36,
   "ratio": 1.004
  },
  {
   "at": "3:38.88",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.32,
   "ratio": 1.004
  },
  {
   "at": "3:39.95",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.48,
   "ratio": 1
  },
  {
   "at": "3:42.09",
   "groups": "C",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.39,
   "ratio": 1
  },
  {
   "at": "3:42.88",
   "groups": "A",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.35,
   "ratio": 1
  },
  {
   "at": "3:55.84",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.33
  },
  {
   "at": "3:55.84",
   "groups": "room",
   "play": "scstd/sub.m4a",
   "loop": false,
   "level": 0.8
  },
  {
   "at": "4:00.13",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.4,
   "ratio": 1.004
  },
  {
   "at": "4:03.64",
   "groups": "D",
   "play": "scstd/rupture-m7.m4a",
   "loop": false,
   "level": 0.45,
   "ratio": 1.01
  },
  {
   "at": "4:06.81",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.15
  },
  {
   "at": "4:09.13",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.33,
   "ratio": 1.004
  },
  {
   "at": "4:09.81",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1.004
  },
  {
   "at": "4:10.60",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.32
  },
  {
   "at": "4:10.62",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1.004
  },
  {
   "at": "4:10.88",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.62,
   "ratio": 1.004
  },
  {
   "at": "4:10.96",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1
  },
  {
   "at": "4:11.10",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.68,
   "ratio": 1.01
  },
  {
   "at": "4:11.77",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.16
  },
  {
   "at": "4:12.21",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.28,
   "ratio": 1
  },
  {
   "at": "4:13.73",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.25,
   "ratio": 1
  },
  {
   "at": "4:14.73",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.1,
   "ratio": 1.004
  },
  {
   "at": "4:16.28",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.24,
   "ratio": 1.004
  },
  {
   "at": "4:16.54",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.23,
   "ratio": 1.004
  },
  {
   "at": "4:16.93",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.2,
   "ratio": 1.004
  },
  {
   "at": "4:18.62",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.16,
   "ratio": 1.004
  },
  {
   "at": "4:19.98",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.23,
   "ratio": 1
  },
  {
   "at": "4:20.45",
   "groups": "D",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.21,
   "ratio": 1
  },
  {
   "at": "4:21.25",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.19,
   "ratio": 1
  },
  {
   "at": "4:29.04",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.32
  },
  {
   "at": "4:31.12",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.55,
   "ratio": 1.004
  },
  {
   "at": "4:32.76",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.61,
   "ratio": 1.01
  },
  {
   "at": "4:34.29",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.3,
   "ratio": 1.004
  },
  {
   "at": "4:34.59",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.26,
   "ratio": 1.004
  },
  {
   "at": "4:37.06",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.16,
   "ratio": 1.004
  },
  {
   "at": "4:38.69",
   "groups": "C",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.33,
   "ratio": 1.01
  },
  {
   "at": "4:39.30",
   "groups": "A",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.28,
   "ratio": 1.01
  },
  {
   "at": "4:43.50",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.18
  },
  {
   "at": "4:45.80",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.37,
   "ratio": 1.004
  },
  {
   "at": "4:46.52",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1.004
  },
  {
   "at": "4:47.30",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.3,
   "ratio": 1.004
  },
  {
   "at": "4:47.61",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.36,
   "ratio": 1
  },
  {
   "at": "4:48.94",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.33,
   "ratio": 1
  },
  {
   "at": "4:50.41",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.29,
   "ratio": 1
  },
  {
   "at": "4:51.41",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.11,
   "ratio": 1.004
  },
  {
   "at": "5:00.00",
   "groups": "room",
   "stop": "scstd/manto.m4a",
   "fade": 40
  },
  {
   "at": "5:30.00",
   "spread": 1.003,
   "glide": 40
  },
  {
   "at": "5:32.54",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.17
  },
  {
   "at": "5:36.17",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.3,
   "ratio": 1.004
  },
  {
   "at": "5:36.36",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.29,
   "ratio": 1.004
  },
  {
   "at": "5:36.92",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.33
  },
  {
   "at": "5:36.92",
   "groups": "room",
   "play": "scstd/sub.m4a",
   "loop": false,
   "level": 0.8
  },
  {
   "at": "5:37.27",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.24,
   "ratio": 1.004
  },
  {
   "at": "5:38.96",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.56,
   "ratio": 1.004
  },
  {
   "at": "5:39.12",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.28,
   "ratio": 1
  },
  {
   "at": "5:39.48",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1
  },
  {
   "at": "5:40.56",
   "groups": "D",
   "play": "scstd/rupture-m7.m4a",
   "loop": false,
   "level": 0.62,
   "ratio": 1.01
  },
  {
   "at": "5:41.15",
   "groups": "D",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.22,
   "ratio": 1
  },
  {
   "at": "5:41.34",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.19
  },
  {
   "at": "5:42.35",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.28,
   "ratio": 1.004
  },
  {
   "at": "5:44.72",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.33,
   "ratio": 1.004
  },
  {
   "at": "5:44.89",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.32,
   "ratio": 1.004
  },
  {
   "at": "5:44.96",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.16,
   "ratio": 1.004
  },
  {
   "at": "5:46.21",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.24,
   "ratio": 1.004
  },
  {
   "at": "5:46.94",
   "groups": "C",
   "play": "scstd/rupture-m7.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1.01
  },
  {
   "at": "5:47.46",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.32,
   "ratio": 1
  },
  {
   "at": "5:47.76",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1
  },
  {
   "at": "5:50.21",
   "groups": "D",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.24,
   "ratio": 1
  },
  {
   "at": "5:53.99",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.3
  },
  {
   "at": "5:57.40",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.44,
   "ratio": 1.004
  },
  {
   "at": "6:00.15",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.48,
   "ratio": 1.01
  },
  {
   "at": "6:01.16",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.16
  },
  {
   "at": "6:01.88",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.15,
   "ratio": 1.004
  },
  {
   "at": "6:03.39",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.29
  },
  {
   "at": "6:04.56",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.3,
   "ratio": 1.004
  },
  {
   "at": "6:04.72",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.29,
   "ratio": 1.004
  },
  {
   "at": "6:05.06",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.53,
   "ratio": 1.004
  },
  {
   "at": "6:06.02",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.22,
   "ratio": 1.004
  },
  {
   "at": "6:06.37",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.57,
   "ratio": 1
  },
  {
   "at": "6:06.65",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.17
  },
  {
   "at": "6:07.30",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.28,
   "ratio": 1
  },
  {
   "at": "6:07.59",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1
  },
  {
   "at": "6:07.84",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.23
  },
  {
   "at": "6:08.85",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.36,
   "ratio": 1.004
  },
  {
   "at": "6:10.01",
   "groups": "D",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.21,
   "ratio": 1
  },
  {
   "at": "6:10.56",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.28,
   "ratio": 1.004
  },
  {
   "at": "6:10.59",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1
  },
  {
   "at": "6:11.22",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.15,
   "ratio": 1.004
  },
  {
   "at": "6:11.26",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.24,
   "ratio": 1.004
  },
  {
   "at": "6:11.30",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.15,
   "ratio": 1.004
  },
  {
   "at": "6:12.35",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.3,
   "ratio": 1.004
  },
  {
   "at": "6:12.62",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.28,
   "ratio": 1.004
  },
  {
   "at": "6:13.01",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.25,
   "ratio": 1.004
  },
  {
   "at": "6:13.76",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1
  },
  {
   "at": "6:15.05",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.23,
   "ratio": 1
  },
  {
   "at": "6:16.05",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1
  },
  {
   "at": "6:16.54",
   "groups": "D",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.29,
   "ratio": 1
  },
  {
   "at": "6:17.33",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.25,
   "ratio": 1
  },
  {
   "at": "6:18.44",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.29
  },
  {
   "at": "6:19.93",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.54,
   "ratio": 1.004
  },
  {
   "at": "6:21.10",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.58,
   "ratio": 1
  },
  {
   "at": "6:26.18",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.31
  },
  {
   "at": "6:26.25",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.15,
   "ratio": 1.004
  },
  {
   "at": "6:26.37",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.15,
   "ratio": 1.004
  },
  {
   "at": "6:27.86",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.56,
   "ratio": 1.004
  },
  {
   "at": "6:29.18",
   "groups": "D",
   "play": "scstd/rupture-deep-m6.m4a",
   "loop": false,
   "level": 0.61,
   "ratio": 1.01
  },
  {
   "at": "6:31.26",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1.004
  },
  {
   "at": "6:34.11",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.16,
   "ratio": 1.004
  },
  {
   "at": "6:35.48",
   "groups": "C",
   "play": "scstd/rupture-deep-m6.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1.01
  },
  {
   "at": "7:06.54",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.17
  },
  {
   "at": "7:09.38",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.33,
   "ratio": 1.004
  },
  {
   "at": "7:10.69",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1.004
  },
  {
   "at": "7:11.49",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.18
  },
  {
   "at": "7:11.66",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1
  },
  {
   "at": "7:11.68",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.21,
   "ratio": 1.004
  },
  {
   "at": "7:14.11",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.25,
   "ratio": 1
  },
  {
   "at": "7:14.33",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1.004
  },
  {
   "at": "7:15.47",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.28,
   "ratio": 1.004
  },
  {
   "at": "7:15.90",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.18
  },
  {
   "at": "7:15.98",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.19,
   "ratio": 1
  },
  {
   "at": "7:16.61",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.33,
   "ratio": 1
  },
  {
   "at": "7:16.75",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.2,
   "ratio": 1.004
  },
  {
   "at": "7:16.96",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.18,
   "ratio": 1.004
  },
  {
   "at": "7:18.74",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1
  },
  {
   "at": "7:19.26",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.32,
   "ratio": 1.004
  },
  {
   "at": "7:19.39",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.32,
   "ratio": 1.004
  },
  {
   "at": "7:20.79",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.24,
   "ratio": 1.004
  },
  {
   "at": "7:21.17",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.19,
   "ratio": 1
  },
  {
   "at": "7:21.59",
   "groups": "D",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.17,
   "ratio": 1
  },
  {
   "at": "7:21.96",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1
  },
  {
   "at": "7:22.21",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.31,
   "ratio": 1
  },
  {
   "at": "7:24.80",
   "groups": "D",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.23,
   "ratio": 1
  },
  {
   "at": "7:29.72",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.22
  },
  {
   "at": "7:33.24",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.35,
   "ratio": 1.004
  },
  {
   "at": "7:33.42",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1.004
  },
  {
   "at": "7:34.52",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1.004
  },
  {
   "at": "7:36.09",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.36,
   "ratio": 1
  },
  {
   "at": "7:36.42",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.34,
   "ratio": 1
  },
  {
   "at": "7:38.45",
   "groups": "D",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1
  },
  {
   "at": "7:38.66",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.16
  },
  {
   "at": "7:40.00",
   "groups": "room",
   "play": "scstd/bell.m4a",
   "loop": false,
   "level": 0.31
  },
  {
   "at": "7:40.17",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.61,
   "ratio": 1.004
  },
  {
   "at": "7:40.30",
   "groups": "C",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.67,
   "ratio": 1.01
  },
  {
   "at": "7:40.89",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.35,
   "ratio": 1.004
  },
  {
   "at": "7:42.64",
   "groups": "A",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.33,
   "ratio": 1
  },
  {
   "at": "7:42.65",
   "groups": "C",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1.004
  },
  {
   "at": "7:42.80",
   "groups": "A",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.49,
   "ratio": 1.004
  },
  {
   "at": "7:43.13",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.24,
   "ratio": 1.004
  },
  {
   "at": "7:44.55",
   "groups": "B",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.36,
   "ratio": 1.004
  },
  {
   "at": "7:45.04",
   "groups": "A",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.54,
   "ratio": 1.01
  },
  {
   "at": "7:45.54",
   "groups": "D",
   "play": "scstd/rupture-m3.m4a",
   "loop": false,
   "level": 0.25,
   "ratio": 1.004
  },
  {
   "at": "7:45.92",
   "groups": "C",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.25,
   "ratio": 1
  },
  {
   "at": "7:46.81",
   "groups": "B",
   "play": "scstd/rupture-m45.m4a",
   "loop": false,
   "level": 0.23,
   "ratio": 1
  },
  {
   "at": "7:48.28",
   "groups": "B",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.4,
   "ratio": 1.01
  },
  {
   "at": "7:50.24",
   "groups": "D",
   "play": "scstd/rupture-m6.m4a",
   "loop": false,
   "level": 0.27,
   "ratio": 1.01
  },
  {
   "at": "7:52.00",
   "groups": "ABCD",
   "ratio": 1,
   "glide": 30,
   "sound": "scstd/chao.m4a"
  },
  {
   "at": "7:52.00",
   "spread": 1,
   "glide": 30
  },
  {
   "at": "8:12.00",
   "stop": "all",
   "fade": 25
  }
 ],
 "end": "8:42.00"
};
