/**
 * Live TV route inventory mapped from Catch-up-TV-and-More's public dev branch.
 * Source inventory only: resolver callbacks are preserved as identifiers; Kodi Python is not executed.
 * Source project is GPL-2.0; see apps/live-tv/THIRD_PARTY_NOTICES.md.
 */
export interface LiveChannel {
  id: string; name: string; regionCode: string; region: string; enabled: boolean;
  resolver?: string; route?: string; group?: string; xmltvId?: string; options?: string[];
}

export const catalogueSource = { repository: "UnpainLlama/plugin.video.catchuptvandmore", branch: "dev", commit: "fb0aa6d933fc53ba62ffaf4d791b17113b1f2516" } as const;

export const regions = [
  {
    "id": "wo",
    "name": "Worldwide",
    "order": 1,
    "sourcePath": "resources/lib/skeletons/wo_live.py"
  },
  {
    "id": "fr",
    "name": "France",
    "order": 2,
    "sourcePath": "resources/lib/skeletons/fr_live.py"
  },
  {
    "id": "ch",
    "name": "Switzerland",
    "order": 3,
    "sourcePath": "resources/lib/skeletons/ch_live.py"
  },
  {
    "id": "be",
    "name": "Belgium",
    "order": 4,
    "sourcePath": "resources/lib/skeletons/be_live.py"
  },
  {
    "id": "lu",
    "name": "Luxembourg",
    "order": 5,
    "sourcePath": "resources/lib/skeletons/lu_live.py"
  },
  {
    "id": "uk",
    "name": "United Kingdom",
    "order": 6,
    "sourcePath": "resources/lib/skeletons/uk_live.py"
  },
  {
    "id": "ie",
    "name": "Ireland",
    "order": 7,
    "sourcePath": "resources/lib/skeletons/ie_live.py"
  },
  {
    "id": "es",
    "name": "Spain",
    "order": 8,
    "sourcePath": "resources/lib/skeletons/es_live.py"
  },
  {
    "id": "it",
    "name": "Italy",
    "order": 9,
    "sourcePath": "resources/lib/skeletons/it_live.py"
  },
  {
    "id": "nl",
    "name": "Netherlands",
    "order": 10,
    "sourcePath": "resources/lib/skeletons/nl_live.py"
  },
  {
    "id": "gr",
    "name": "Greece",
    "order": 11,
    "sourcePath": "resources/lib/skeletons/gr_live.py"
  },
  {
    "id": "pl",
    "name": "Poland",
    "order": 12,
    "sourcePath": "resources/lib/skeletons/pl_live.py"
  },
  {
    "id": "ro",
    "name": "Romania",
    "order": 13,
    "sourcePath": "resources/lib/skeletons/ro_live.py"
  },
  {
    "id": "sk",
    "name": "Slovakia",
    "order": 14,
    "sourcePath": "resources/lib/skeletons/sk_live.py"
  },
  {
    "id": "si",
    "name": "Slovenia",
    "order": 15,
    "sourcePath": "resources/lib/skeletons/si_live.py"
  },
  {
    "id": "lt",
    "name": "Lithuania",
    "order": 16,
    "sourcePath": "resources/lib/skeletons/lt_live.py"
  },
  {
    "id": "mk",
    "name": "North Macedonia",
    "order": 17,
    "sourcePath": "resources/lib/skeletons/mk_live.py"
  },
  {
    "id": "ca",
    "name": "Canada",
    "order": 18,
    "sourcePath": "resources/lib/skeletons/ca_live.py"
  },
  {
    "id": "us",
    "name": "United States",
    "order": 19,
    "sourcePath": "resources/lib/skeletons/us_live.py"
  },
  {
    "id": "jp",
    "name": "Japan",
    "order": 20,
    "sourcePath": "resources/lib/skeletons/jp_live.py"
  },
  {
    "id": "cn",
    "name": "China",
    "order": 21,
    "sourcePath": "resources/lib/skeletons/cn_live.py"
  },
  {
    "id": "sg",
    "name": "Singapore",
    "order": 22,
    "sourcePath": "resources/lib/skeletons/sg_live.py"
  },
  {
    "id": "tr",
    "name": "Turkey",
    "order": 23,
    "sourcePath": "resources/lib/skeletons/tr_live.py"
  },
  {
    "id": "ma",
    "name": "Morocco",
    "order": 24,
    "sourcePath": "resources/lib/skeletons/ma_live.py"
  },
  {
    "id": "tn",
    "name": "Tunisia",
    "order": 25,
    "sourcePath": "resources/lib/skeletons/tn_live.py"
  },
  {
    "id": "cm",
    "name": "Cameroon",
    "order": 26,
    "sourcePath": "resources/lib/skeletons/cm_live.py"
  },
  {
    "id": "et",
    "name": "Ethiopia",
    "order": 27,
    "sourcePath": "resources/lib/skeletons/et_live.py"
  },
  {
    "id": "bo",
    "name": "Bolivia",
    "order": 28,
    "sourcePath": "resources/lib/skeletons/bo_live.py"
  },
  {
    "id": "pe",
    "name": "Peru",
    "order": 29,
    "sourcePath": "resources/lib/skeletons/pe_live.py"
  },
  {
    "id": "ve",
    "name": "Venezuela",
    "order": 30,
    "sourcePath": "resources/lib/skeletons/ve_live.py"
  },
  {
    "id": "sa",
    "name": "Saudi Arabia",
    "order": 31,
    "sourcePath": "resources/lib/skeletons/sa_live.py"
  }
] as const;

export const channels: LiveChannel[] = [
  {
    "id": "rtl_tvi",
    "name": "RTL-TVI",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/rtlplaybe:get_live_url",
    "group": "Belgique fr",
    "xmltvId": "C168.api.telerama.fr"
  },
  {
    "id": "plug_rtl",
    "name": "PLUG RTL",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/rtlplaybe:get_live_url",
    "group": "Belgique fr",
    "xmltvId": "C377.api.telerama.fr"
  },
  {
    "id": "club_rtl",
    "name": "CLUB RTL",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/rtlplaybe:get_live_url",
    "group": "Belgique fr",
    "xmltvId": "C50.api.telerama.fr"
  },
  {
    "id": "telemb",
    "name": "Télé MB",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/telemb:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "rtc",
    "name": "RTC Télé Liège",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/rtc:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "auvio",
    "name": "RTBF Auvio",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "route": "/resources/lib/channels/be/rtbf:list_lives",
    "group": "Belgique fr"
  },
  {
    "id": "tvlux",
    "name": "TV Lux",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/tvlux:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "rtl_district",
    "name": "RTL district",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/rtlplaybe:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "bel_rtl",
    "name": "BEL RTL",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/rtlplaybe:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "contact",
    "name": "Contact",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/rtlplaybe:get_live_url",
    "group": "Belgique fr Radio"
  },
  {
    "id": "bx1",
    "name": "BX1",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/bx1:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "een",
    "name": "Één",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/vrt:get_live_url",
    "group": "België nl",
    "xmltvId": "C23.api.telerama.fr"
  },
  {
    "id": "canvas",
    "name": "Canvas",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/vrt:get_live_url",
    "group": "België nl"
  },
  {
    "id": "ketnet",
    "name": "Ketnet",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/vrt:get_live_url",
    "group": "België nl",
    "xmltvId": "C1280.api.telerama.fr"
  },
  {
    "id": "nrjhitstvbe",
    "name": "NRJ Hits TV",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/nrjhitstvbe:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "tvcom",
    "name": "TV Com",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/tvcom:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "bouke",
    "name": "Bouké",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/bouke:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "abxplore",
    "name": "ABXPLORE",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/abbe:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "ab3",
    "name": "AB3",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/abbe:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "ln24",
    "name": "LN24",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/ln24:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "laune",
    "name": "La Une",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/rtbf:set_live_url",
    "group": "Belgique fr",
    "xmltvId": "C164.api.telerama.fr"
  },
  {
    "id": "tipiktv",
    "name": "Tipik",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/rtbf:set_live_url",
    "group": "Belgique fr",
    "xmltvId": "C187.api.telerama.fr"
  },
  {
    "id": "latrois",
    "name": "La Trois",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/rtbf:set_live_url",
    "group": "Belgique fr",
    "xmltvId": "C892.api.telerama.fr"
  },
  {
    "id": "tipik",
    "name": "TipikVision",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/rtbf:set_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "actv",
    "name": "Antenne Centre TV",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/actv:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "telesambre",
    "name": "Télésambre",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/telesambre:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "atv",
    "name": "ATV (Antwerpen)",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/atv:get_live_url",
    "group": "België nl"
  },
  {
    "id": "bruzz",
    "name": "BRUZZ (Brussel)",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/bruzz:get_live_url",
    "group": "België nl"
  },
  {
    "id": "focuswtv",
    "name": "Focus & WTV (West-Vlaanderen)",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/focuswtv:get_live_url",
    "group": "België nl"
  },
  {
    "id": "robtv",
    "name": "ROB-tv (Oost-Brabant)",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/robtv:get_live_url",
    "group": "België nl"
  },
  {
    "id": "tvl",
    "name": "TVL (Limburg)",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/tvl:get_live_url",
    "group": "België nl"
  },
  {
    "id": "tvoost",
    "name": "TV Oost (Oost-Vlaanderen)",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/tvoost:get_live_url",
    "group": "België nl"
  },
  {
    "id": "hln_live",
    "name": "HLN Live",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/hln:get_live_url",
    "group": "België nl"
  },
  {
    "id": "canalzoom",
    "name": "Canal Zoom",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/canalzoom:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "matele",
    "name": "MATELE",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/matele:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "notele",
    "name": "notélé",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/notele:get_live_url",
    "group": "Belgique fr"
  },
  {
    "id": "mnm",
    "name": "MNM",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/mnm:get_live_url",
    "group": "België nl"
  },
  {
    "id": "citymusic",
    "name": "City-Music",
    "regionCode": "be",
    "region": "Belgium",
    "enabled": true,
    "resolver": "/resources/lib/channels/be/citymusic:get_live_url",
    "group": "België nl"
  },
  {
    "id": "atb",
    "name": "ATB",
    "regionCode": "bo",
    "region": "Bolivia",
    "enabled": true,
    "resolver": "/resources/lib/channels/bo/atb:get_live_url",
    "group": "Bolivia"
  },
  {
    "id": "bolivia_tv",
    "name": "Bolivia TV",
    "regionCode": "bo",
    "region": "Bolivia",
    "enabled": true,
    "resolver": "/resources/lib/channels/bo/boliviatv:get_live_url",
    "group": "Bolivia"
  },
  {
    "id": "reduno",
    "name": "Red Uno",
    "regionCode": "bo",
    "region": "Bolivia",
    "enabled": true,
    "resolver": "/resources/lib/channels/bo/reduno:get_live_url",
    "group": "Bolivia"
  },
  {
    "id": "tvumsa",
    "name": "TVU La Paz",
    "regionCode": "bo",
    "region": "Bolivia",
    "enabled": true,
    "resolver": "/resources/lib/channels/bo/tvumsa:get_live_url",
    "group": "Bolivia"
  },
  {
    "id": "telequebec",
    "name": "Télé-Québec",
    "regionCode": "ca",
    "region": "Canada",
    "enabled": true,
    "resolver": "/resources/lib/channels/ca/telequebec:get_live_url",
    "xmltvId": "I63040.json.schedulesdirect.org"
  },
  {
    "id": "tva",
    "name": "TVA",
    "regionCode": "ca",
    "region": "Canada",
    "enabled": true,
    "resolver": "/resources/lib/channels/ca/tva:get_live_url",
    "xmltvId": "I72755.json.schedulesdirect.org"
  },
  {
    "id": "icitele",
    "name": "ICI Télé",
    "regionCode": "ca",
    "region": "Canada",
    "enabled": true,
    "resolver": "/resources/lib/channels/ca/icitele:get_live_url",
    "xmltvId": "I72984.json.schedulesdirect.org",
    "options": [
      "Vancouver",
      "Regina",
      "Toronto",
      "Edmonton",
      "Rimouski",
      "Québec",
      "Winnipeg",
      "Moncton",
      "Ottawa",
      "Sherbrooke",
      "Trois-Rivières",
      "Montréal"
    ]
  },
  {
    "id": "icirdi",
    "name": "ICI RDI",
    "regionCode": "ca",
    "region": "Canada",
    "enabled": true,
    "resolver": "/resources/lib/channels/ca/icirdi:get_live_url",
    "xmltvId": "I60327.json.schedulesdirect.org"
  },
  {
    "id": "ntvca",
    "name": "NTV",
    "regionCode": "ca",
    "region": "Canada",
    "enabled": true,
    "resolver": "/resources/lib/channels/ca/ntvca:get_live_url",
    "xmltvId": "I14926.json.schedulesdirect.org"
  },
  {
    "id": "telemag",
    "name": "Télé-Mag",
    "regionCode": "ca",
    "region": "Canada",
    "enabled": true,
    "resolver": "/resources/lib/channels/ca/telemag:get_live_url",
    "xmltvId": "I72595.json.schedulesdirect.org"
  },
  {
    "id": "noovo",
    "name": "Noovo",
    "regionCode": "ca",
    "region": "Canada",
    "enabled": true,
    "resolver": "/resources/lib/channels/ca/noovo:get_live_url",
    "xmltvId": "I58688.json.schedulesdirect.org"
  },
  {
    "id": "cbc",
    "name": "CBC",
    "regionCode": "ca",
    "region": "Canada",
    "enabled": true,
    "resolver": "/resources/lib/channels/ca/cbc:get_live_url",
    "xmltvId": "I58494.json.schedulesdirect.org",
    "options": [
      "Ottawa",
      "Montreal",
      "Charlottetown",
      "Fredericton",
      "Halifax",
      "Windsor",
      "Yellowknife",
      "Winnipeg",
      "Regina",
      "Calgary",
      "Edmonton",
      "Vancouver",
      "Toronto",
      "St. John's"
    ]
  },
  {
    "id": "lcn",
    "name": "LCN",
    "regionCode": "ca",
    "region": "Canada",
    "enabled": false,
    "resolver": "/resources/lib/channels/ca/tva:get_live_url",
    "xmltvId": "I67231.json.schedulesdirect.org"
  },
  {
    "id": "yoopa",
    "name": "Yoopa",
    "regionCode": "ca",
    "region": "Canada",
    "enabled": false,
    "resolver": "/resources/lib/channels/ca/tva:get_live_url",
    "xmltvId": "I67449.json.schedulesdirect.org"
  },
  {
    "id": "tvm3",
    "name": "TVM3",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/tvm3:get_live_url"
  },
  {
    "id": "rtsun",
    "name": "RTS Un",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url",
    "xmltvId": "C202.api.telerama.fr"
  },
  {
    "id": "rtsdeux",
    "name": "RTS Deux",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url",
    "xmltvId": "C183.api.telerama.fr"
  },
  {
    "id": "rtsinfo",
    "name": "RTS Info",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url"
  },
  {
    "id": "rtscouleur3",
    "name": "RTS Couleur 3",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url"
  },
  {
    "id": "rsila1",
    "name": "RSI La 1",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url",
    "xmltvId": "C200.api.telerama.fr"
  },
  {
    "id": "rsila2",
    "name": "RSI La 2",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url",
    "xmltvId": "C201.api.telerama.fr"
  },
  {
    "id": "srf1",
    "name": "SRF 1",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url",
    "xmltvId": "C59.api.telerama.fr"
  },
  {
    "id": "srfinfo",
    "name": "SRF Info",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url"
  },
  {
    "id": "srfzwei",
    "name": "SRF Zwei",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url"
  },
  {
    "id": "rtraufsrf1",
    "name": "RTR auf SRF 1",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url"
  },
  {
    "id": "rtraufsrfinfo",
    "name": "RTR auf SRF Info",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url"
  },
  {
    "id": "rtraufsrf2",
    "name": "RTR auf SRF 2",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/srgssr:get_live_url"
  },
  {
    "id": "teleticino",
    "name": "Teleticino",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/teleticino:get_live_url"
  },
  {
    "id": "lemanbleu",
    "name": "Léman Bleu",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/lemanbleu:get_live_url"
  },
  {
    "id": "telem1",
    "name": "Tele M1",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/telem1:get_live_url"
  },
  {
    "id": "lfmtv",
    "name": "LFM TV",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/lfmtv:get_live_url"
  },
  {
    "id": "latele",
    "name": "LATELE",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/latele:get_live_url"
  },
  {
    "id": "canal9",
    "name": "CANAL9",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/canal9:get_live_url"
  },
  {
    "id": "canalalpha",
    "name": "CANALALPHA",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/canalalpha:get_live_url"
  },
  {
    "id": "CARAC1",
    "name": "CARAC1",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/carac:get_live_url"
  },
  {
    "id": "CARAC2",
    "name": "CARAC2",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/carac:get_live_url"
  },
  {
    "id": "CARAC3",
    "name": "CARAC3",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/carac:get_live_url"
  },
  {
    "id": "CARAC4",
    "name": "CARAC4",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/carac:get_live_url"
  },
  {
    "id": "alpenwelle",
    "name": "alpen-welle",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/alpenwelle:get_live_url"
  },
  {
    "id": "blick",
    "name": "Blick",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/blick:get_live_url"
  },
  {
    "id": "dieneuezeit",
    "name": "Die Neue Zeit",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/dieneuezeit:get_live_url"
  },
  {
    "id": "dieutv",
    "name": "DieuTV",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/dieutv:get_live_url"
  },
  {
    "id": "dritatv",
    "name": "DritaTV",
    "regionCode": "ch",
    "region": "Switzerland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ch/dritatv:get_live_url"
  },
  {
    "id": "crtv",
    "name": "CRTV",
    "regionCode": "cm",
    "region": "Cameroon",
    "enabled": true,
    "resolver": "/resources/lib/channels/cm/crtv:get_live_url"
  },
  {
    "id": "crtvnews",
    "name": "CRTV News",
    "regionCode": "cm",
    "region": "Cameroon",
    "enabled": true,
    "resolver": "/resources/lib/channels/cm/crtv:get_live_url"
  },
  {
    "id": "cctv1",
    "name": "CCTV-1 综合",
    "regionCode": "cn",
    "region": "China",
    "enabled": true,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv2",
    "name": "CCTV-2 财经",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv3",
    "name": "CCTV-3 综艺",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv4",
    "name": "CCTV-4 中文国际（亚）",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctveurope",
    "name": "CCTV-4 中文国际（欧）",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctvamerica",
    "name": "CCTV-4 中文国际（美）",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv5",
    "name": "CCTV-5 体育",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv5plus",
    "name": "CCTV-5+ 体育赛事",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv6",
    "name": "CCTV-6 电影",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv7",
    "name": "CCTV-7 军事农业",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv8",
    "name": "CCTV-8 电视剧",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctvjilu",
    "name": "CCTV-9 纪录",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv10",
    "name": "CCTV-10 科教",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv11",
    "name": "CCTV-11 戏曲",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv12",
    "name": "CCTV-12 社会与法",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv13",
    "name": "CCTV-13 新闻",
    "regionCode": "cn",
    "region": "China",
    "enabled": true,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctvchild",
    "name": "CCTV-14 少儿",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "cctv15",
    "name": "CCTV-15 音乐",
    "regionCode": "cn",
    "region": "China",
    "enabled": false,
    "resolver": "/resources/lib/channels/cn/cctv:get_live_url"
  },
  {
    "id": "telecinco",
    "name": "Telecinco",
    "regionCode": "es",
    "region": "Spain",
    "enabled": false,
    "resolver": "/resources/lib/channels/es/mitele:get_live_url"
  },
  {
    "id": "cuatro",
    "name": "Cuatro",
    "regionCode": "es",
    "region": "Spain",
    "enabled": false,
    "resolver": "/resources/lib/channels/es/mitele:get_live_url"
  },
  {
    "id": "fdf",
    "name": "Factoria de Ficcion",
    "regionCode": "es",
    "region": "Spain",
    "enabled": false,
    "resolver": "/resources/lib/channels/es/mitele:get_live_url"
  },
  {
    "id": "boing",
    "name": "Boing",
    "regionCode": "es",
    "region": "Spain",
    "enabled": false,
    "resolver": "/resources/lib/channels/es/mitele:get_live_url"
  },
  {
    "id": "energy",
    "name": "Energy TV",
    "regionCode": "es",
    "region": "Spain",
    "enabled": false,
    "resolver": "/resources/lib/channels/es/mitele:get_live_url"
  },
  {
    "id": "divinity",
    "name": "Divinity",
    "regionCode": "es",
    "region": "Spain",
    "enabled": false,
    "resolver": "/resources/lib/channels/es/mitele:get_live_url"
  },
  {
    "id": "bemad",
    "name": "Be Mad",
    "regionCode": "es",
    "region": "Spain",
    "enabled": false,
    "resolver": "/resources/lib/channels/es/mitele:get_live_url"
  },
  {
    "id": "realmadridtv",
    "name": "Realmadrid TV",
    "regionCode": "es",
    "region": "Spain",
    "enabled": true,
    "resolver": "/resources/lib/channels/es/realmadridtv:get_live_url"
  },
  {
    "id": "paramountchannel_es",
    "name": "Paramount Channel (ES)",
    "regionCode": "es",
    "region": "Spain",
    "enabled": true,
    "resolver": "/resources/lib/channels/es/paramountchannel_es:get_live_url"
  },
  {
    "id": "la1",
    "name": "La 1",
    "regionCode": "es",
    "region": "Spain",
    "enabled": true,
    "resolver": "/resources/lib/channels/es/rtve:get_live_url"
  },
  {
    "id": "la2",
    "name": "La 2",
    "regionCode": "es",
    "region": "Spain",
    "enabled": true,
    "resolver": "/resources/lib/channels/es/rtve:get_live_url"
  },
  {
    "id": "tdp",
    "name": "Teledeporte",
    "regionCode": "es",
    "region": "Spain",
    "enabled": true,
    "resolver": "/resources/lib/channels/es/rtve:get_live_url"
  },
  {
    "id": "24h",
    "name": "Canal 24 horas",
    "regionCode": "es",
    "region": "Spain",
    "enabled": true,
    "resolver": "/resources/lib/channels/es/rtve:get_live_url"
  },
  {
    "id": "trece",
    "name": "Trece",
    "regionCode": "es",
    "region": "Spain",
    "enabled": true,
    "resolver": "/resources/lib/channels/es/trece:get_live_url"
  },
  {
    "id": "adis",
    "name": "Addis TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "afri",
    "name": "Afrihealth",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "ahadu",
    "name": "Ahadu TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "aleph",
    "name": "Aleph TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "amma",
    "name": "Amhara TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "arts",
    "name": "ARTS TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "asham",
    "name": "Asham TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "asrat",
    "name": "ASRAT MEDIA",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "ava",
    "name": "AVA TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "balage",
    "name": "Balageru",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "bisrat",
    "name": "Bisrat TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "dws",
    "name": "DW TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "etvm",
    "name": "EBC MEZINAGNA",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "etvq",
    "name": "EBC QUANQUAWOCH",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "etvz",
    "name": "EBC ZENA",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "ectv",
    "name": "ECTV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "eritr",
    "name": "Eritrea TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "esat",
    "name": "ESAT",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "estv",
    "name": "ES TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "fbctv",
    "name": "Fana TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "gloryg",
    "name": "Glory of GOD TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "holys",
    "name": "Holy Spirit TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "jtv",
    "name": "JTV ETHIOPIA",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "ltv",
    "name": "LTV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "moe",
    "name": "MoE",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "nahoo",
    "name": "Nahoo TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "obn",
    "name": "OBN",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "obs",
    "name": "OBS",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "omn",
    "name": "OMN",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "onn",
    "name": "ONN TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "south",
    "name": "Southern TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "tigrai",
    "name": "Tigrai TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "walta",
    "name": "Walta TV",
    "regionCode": "et",
    "region": "Ethiopia",
    "enabled": true,
    "resolver": "/resources/lib/channels/et/video2b:get_live_url"
  },
  {
    "id": "tf1",
    "name": "TF1",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tf1plus:get_live_url",
    "group": "TNT",
    "xmltvId": "C192.api.telerama.fr"
  },
  {
    "id": "france-2",
    "name": "France 2",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/francetv:get_live_url",
    "group": "TNT",
    "xmltvId": "C4.api.telerama.fr"
  },
  {
    "id": "france-3",
    "name": "France 3",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/francetv:get_live_url",
    "group": "TNT",
    "xmltvId": "C80.api.telerama.fr"
  },
  {
    "id": "france-4",
    "name": "France 4",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/francetv:get_live_url",
    "group": "TNT",
    "xmltvId": "C78.api.telerama.fr"
  },
  {
    "id": "france-5",
    "name": "France 5",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/francetv:get_live_url",
    "group": "TNT",
    "xmltvId": "C47.api.telerama.fr"
  },
  {
    "id": "m6",
    "name": "M6",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/6play:get_live_url",
    "group": "TNT",
    "xmltvId": "C118.api.telerama.fr"
  },
  {
    "id": "lcp",
    "name": "LCP Assemblée Nationale",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/lcp:get_live_url",
    "group": "TNT",
    "xmltvId": "C234.api.telerama.fr"
  },
  {
    "id": "w9",
    "name": "W9",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/6play:get_live_url",
    "group": "TNT",
    "xmltvId": "C119.api.telerama.fr"
  },
  {
    "id": "tmc",
    "name": "TMC",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tf1plus:get_live_url",
    "group": "TNT",
    "xmltvId": "C195.api.telerama.fr"
  },
  {
    "id": "tfx",
    "name": "TFX",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tf1plus:get_live_url",
    "group": "TNT",
    "xmltvId": "C446.api.telerama.fr"
  },
  {
    "id": "gulli",
    "name": "Gulli",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/6play:get_live_url",
    "group": "TNT",
    "xmltvId": "C482.api.telerama.fr"
  },
  {
    "id": "BFM TV",
    "name": "BFM TV",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/bfmtv:get_live_url",
    "group": "TNT",
    "xmltvId": "C481.api.telerama.fr"
  },
  {
    "id": "cnews",
    "name": "CNews",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/mycanal:get_live_url",
    "group": "TNT",
    "xmltvId": "C226.api.telerama.fr"
  },
  {
    "id": "lci",
    "name": "LCI",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/lci:get_live_url",
    "group": "TNT",
    "xmltvId": "C112.api.telerama.fr"
  },
  {
    "id": "franceinfo",
    "name": "France Info",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/francetv:get_live_url",
    "group": "TNT",
    "xmltvId": "C2111.api.telerama.fr"
  },
  {
    "id": "cstar",
    "name": "CStar",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/mycanal:get_live_url",
    "group": "TNT",
    "xmltvId": "C458.api.telerama.fr"
  },
  {
    "id": "t18",
    "name": "T18",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/t18:get_live_url",
    "group": "TNT",
    "xmltvId": "C4139.api.telerama.fr"
  },
  {
    "id": "novo19",
    "name": "Novo19",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/novo19:get_live_url",
    "group": "TNT",
    "xmltvId": "C4138.api.telerama.fr"
  },
  {
    "id": "tf1-series-films",
    "name": "TF1 Séries Films",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tf1plus:get_live_url",
    "group": "TNT",
    "xmltvId": "C1404.api.telerama.fr"
  },
  {
    "id": "lequipe",
    "name": "L'Équipe",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/lequipe:get_live_url",
    "group": "TNT",
    "xmltvId": "C1401.api.telerama.fr"
  },
  {
    "id": "6ter",
    "name": "6ter",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/6play:get_live_url",
    "group": "TNT",
    "xmltvId": "C1403.api.telerama.fr"
  },
  {
    "id": "RMC STORY",
    "name": "RMC Story",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/rmcplus:get_live_url",
    "group": "TNT",
    "xmltvId": "C1402.api.telerama.fr"
  },
  {
    "id": "RMC Découverte",
    "name": "RMC Découverte",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/rmcplus:get_live_url",
    "group": "TNT",
    "xmltvId": "C1400.api.telerama.fr"
  },
  {
    "id": "RMC Life",
    "name": "RMC Life",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/rmcplus:get_live_url",
    "group": "TNT",
    "xmltvId": "C1399.api.telerama.fr"
  },
  {
    "id": "publicsenat",
    "name": "Public Sénat",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/publicsenat:get_live_url",
    "group": "TNT",
    "xmltvId": "C234.api.telerama.fr"
  },
  {
    "id": "spectacles-et-culture",
    "name": "Culturebox",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/francetv:get_live_url",
    "xmltvId": "C3163.api.telerama.fr"
  },
  {
    "id": "france-tv",
    "name": "France TV  Multpile directs",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "route": "/resources/lib/channels/fr/francetv:get_multi_live_url"
  },
  {
    "id": "rmc-plus",
    "name": "RMC+  Multiple directs",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "route": "/resources/lib/channels/fr/rmcplus:get_multi_live_url"
  },
  {
    "id": "francetvsport",
    "name": "France TV Sport (francetv)",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "route": "/resources/lib/channels/fr/francetvsport:list_lives",
    "group": "Satellite/FAI"
  },
  {
    "id": "france3regions",
    "name": "France 3 Régions",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/france3regions:get_live_url",
    "group": "Région"
  },
  {
    "id": "la_1ere",
    "name": "La 1ère",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/la_1ere:get_live_url",
    "group": "Région",
    "xmltvId": "C329.api.telerama.fr",
    "options": [
      "Guadeloupe",
      "Guyane",
      "Martinique",
      "Mayotte",
      "Nouvelle Calédonie",
      "Polynésie",
      "Réunion",
      "St-Pierre et Miquelon",
      "Wallis et Futuna"
    ]
  },
  {
    "id": "antennereunion",
    "name": "Antenne Réunion",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/antennereunion:get_live_url",
    "group": "Région"
  },
  {
    "id": "tntv",
    "name": "Tahiti Nui Télévision",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tntv:get_live_url",
    "group": "Région"
  },
  {
    "id": "matele",
    "name": "viàMaTélé",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/via_matele:get_live_url",
    "group": "Région"
  },
  {
    "id": "viavosges",
    "name": "viàVosges",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/via:get_live_url",
    "group": "Région"
  },
  {
    "id": "BFM_regions",
    "name": "BFM Régions",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/bfmtv:get_live_url",
    "group": "Région",
    "options": [
      "BFM ALSACE",
      "BFM DICI HAUTE-PROVENCE",
      "BFM DICI ALPES DU SUD",
      "BFM GRAND LILLE",
      "BFM GRAND LITTORAL",
      "BFM LYON",
      "BFM MARSEILLE PROVENCE",
      "BFM NORMANDIE",
      "BFM TOULON VAR"
    ]
  },
  {
    "id": "tv8montblanc",
    "name": "8 Mont-Blanc",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tv8montblanc:get_live_url",
    "group": "Région"
  },
  {
    "id": "biptv",
    "name": "BIP TV",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/biptv:get_live_url",
    "group": "Région"
  },
  {
    "id": "figarotv",
    "name": "Figaro TV Ile-de-France",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/figarotv:get_live_url",
    "group": "Région"
  },
  {
    "id": "20minutes",
    "name": "20 Minutes Ile de France",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/20minutes:get_live_url",
    "group": "Région"
  },
  {
    "id": "lmtv",
    "name": "LMTV Sarthe",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/lmtv:get_live_url",
    "group": "Région",
    "xmltvId": "C535.api.telerama.fr"
  },
  {
    "id": "moselletv",
    "name": "Moselle TV",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/moselletv:get_live_url",
    "group": "Région",
    "xmltvId": "C1045.api.telerama.fr"
  },
  {
    "id": "tebeo",
    "name": "Tébéo & Tébésud",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tebeo:get_live_url",
    "group": "Région"
  },
  {
    "id": "telenantes",
    "name": "TéléNantes",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/telenantes:get_live_url",
    "group": "Région",
    "xmltvId": "C491.api.telerama.fr"
  },
  {
    "id": "telepaese",
    "name": "TéléPaese",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/telepaese:get_live_url",
    "group": "Région"
  },
  {
    "id": "tl7",
    "name": "Télévision Loire 7",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tl7:get_live_url",
    "group": "Région"
  },
  {
    "id": "tgplus",
    "name": "TG+",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tgplus:get_live_url",
    "group": "Région"
  },
  {
    "id": "tlc",
    "name": "TLC",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tlc:get_live_url",
    "group": "Région"
  },
  {
    "id": "tv7bordeaux",
    "name": "TV7 Bordeaux",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tv7bordeaux:get_live_url",
    "group": "Région",
    "xmltvId": "C273.api.telerama.fr"
  },
  {
    "id": "tv7colmar",
    "name": "TV7 Colmar",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tv7colmar:get_live_url",
    "group": "Région"
  },
  {
    "id": "tvmonaco",
    "name": "TvMonaco",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tvmonaco:get_live_url",
    "group": "Région"
  },
  {
    "id": "tvpifr",
    "name": "TVPI télévision d'ici",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tvpifr:get_live_url",
    "group": "Région"
  },
  {
    "id": "tvr",
    "name": "TVR",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tvr:get_live_url",
    "group": "Région",
    "xmltvId": "C539.api.telerama.fr"
  },
  {
    "id": "tvt",
    "name": "TVT Val de Loire",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tvt:get_live_url",
    "group": "Région",
    "xmltvId": "C540.api.telerama.fr"
  },
  {
    "id": "tvvendee",
    "name": "TV Vendée",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tvvendee:get_live_url",
    "group": "Région"
  },
  {
    "id": "tvv78",
    "name": "TV78",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/tv78:get_live_url",
    "group": "Région"
  },
  {
    "id": "luckyjack",
    "name": "Lucky Jack",
    "regionCode": "fr",
    "region": "France",
    "enabled": false,
    "resolver": "/resources/lib/channels/fr/abweb:get_live_url",
    "group": "Satellite/FAI"
  },
  {
    "id": "mb",
    "name": "M6 Boutique",
    "regionCode": "fr",
    "region": "France",
    "enabled": false,
    "resolver": "/resources/lib/channels/fr/6play:get_live_url",
    "group": "Satellite/FAI",
    "xmltvId": "C184.api.telerama.fr"
  },
  {
    "id": "BFM Business",
    "name": "BFM Business",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/bfmtv:get_live_url",
    "group": "Satellite/FAI",
    "xmltvId": "C1073.api.telerama.fr"
  },
  {
    "id": "BFM2",
    "name": "BFM2",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/bfmtv:get_live_url",
    "group": "Satellite/FAI"
  },
  {
    "id": "cnews_prime",
    "name": "CNews Prime",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/mycanal:get_live_url",
    "group": "Satellite/FAI"
  },
  {
    "id": "bsmart",
    "name": "B Smart",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/bsmart:get_live_url",
    "group": "Satellite/FAI"
  },
  {
    "id": "TECH",
    "name": "TECH & CO",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/rmcplus:get_live_url",
    "group": "Satellite/FAI"
  },
  {
    "id": "gong",
    "name": "Gong",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/gong/get_live_url",
    "group": "Satellite/FAI"
  },
  {
    "id": "kto",
    "name": "KTO",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/kto:get_live_url",
    "group": "Satellite/FAI",
    "xmltvId": "C110.api.telerama.fr"
  },
  {
    "id": "europe1",
    "name": "Europe 1",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/mycanal:get_live_url",
    "group": "Radio"
  },
  {
    "id": "franceinter",
    "name": "France Inter",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/franceinter:get_live_url",
    "group": "Radio"
  },
  {
    "id": "funradio",
    "name": "Fun Radio",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/rtl:get_live_url",
    "group": "Radio"
  },
  {
    "id": "rtl",
    "name": "RTL",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/rtl:get_live_url",
    "group": "Radio"
  },
  {
    "id": "rtl2",
    "name": "RTL 2",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/rtl:get_live_url",
    "group": "Radio"
  },
  {
    "id": "sudradio",
    "name": "Sud Radio",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/sudradio:get_live_url",
    "group": "Radio"
  },
  {
    "id": "sportenfrance",
    "name": "Sport en France",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/sportenfrance:get_live_url",
    "group": "Satellite/FAI"
  },
  {
    "id": "lequipelive",
    "name": "L'Equipe Live",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "route": "/resources/lib/channels/fr/lequipe:get_multi_live_url",
    "group": "TNT"
  },
  {
    "id": "equidia-live2",
    "name": "Equidia",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/equidia:get_live_url",
    "group": "Satellite/FAI",
    "xmltvId": "C64.api.telerama.fr"
  },
  {
    "id": "equidia-racingtrot",
    "name": "Equidia Racing Trot",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/equidia:get_live_url",
    "group": "Satellite/FAI"
  },
  {
    "id": "equidia-racingmag",
    "name": "Equidia Racing Mag",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/equidia:get_live_url",
    "group": "Satellite/FAI"
  },
  {
    "id": "equidia-racinggalop",
    "name": "Equidia Racing Galop",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/equidia:get_live_url",
    "group": "Satellite/FAI"
  },
  {
    "id": "equidia-racing",
    "name": "Equidia Racing",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/equidia:get_live_url",
    "group": "Satellite/FAI",
    "options": [
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8"
    ]
  },
  // Additional Kids source: UnpainLlama/iptv streams/fr.m3u (Nickelodeon.fr@SD).
  {
    "id": "nickelodeon",
    "name": "Nickelodeon (France)",
    "regionCode": "fr",
    "region": "France",
    "enabled": true,
    "resolver": "/resources/lib/channels/fr/nickelodeon:get_live_url",
    "group": "Kids",
    "xmltvId": "Nickelodeon.fr@SD"
  },
  {
    "id": "ept1",
    "name": "EPT1",
    "regionCode": "gr",
    "region": "Greece",
    "enabled": true,
    "resolver": "/resources/lib/channels/gr/ept:get_live_url"
  },
  {
    "id": "ept2",
    "name": "EPT2",
    "regionCode": "gr",
    "region": "Greece",
    "enabled": true,
    "resolver": "/resources/lib/channels/gr/ept:get_live_url"
  },
  {
    "id": "ept3",
    "name": "EPT3",
    "regionCode": "gr",
    "region": "Greece",
    "enabled": true,
    "resolver": "/resources/lib/channels/gr/ept:get_live_url"
  },
  {
    "id": "eptsport1",
    "name": "EPT Sport 1",
    "regionCode": "gr",
    "region": "Greece",
    "enabled": true,
    "resolver": "/resources/lib/channels/gr/ept:get_live_url"
  },
  {
    "id": "eptsport2",
    "name": "EPT Sport 2",
    "regionCode": "gr",
    "region": "Greece",
    "enabled": true,
    "resolver": "/resources/lib/channels/gr/ept:get_live_url"
  },
  {
    "id": "eptkids",
    "name": "EPT Kids",
    "regionCode": "gr",
    "region": "Greece",
    "enabled": true,
    "resolver": "/resources/lib/channels/gr/ept:get_live_url"
  },
  {
    "id": "eptnews",
    "name": "EPT News",
    "regionCode": "gr",
    "region": "Greece",
    "enabled": true,
    "resolver": "/resources/lib/channels/gr/ept:get_live_url"
  },
  {
    "id": "RTEONE",
    "name": "RTÉ One",
    "regionCode": "ie",
    "region": "Ireland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ie/rte:get_live_url"
  },
  {
    "id": "RTE2",
    "name": "RTÉ2",
    "regionCode": "ie",
    "region": "Ireland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ie/rte:get_live_url"
  },
  {
    "id": "RTENewsNow",
    "name": "RTÉ News",
    "regionCode": "ie",
    "region": "Ireland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ie/rte:get_live_url"
  },
  {
    "id": "RTEJr",
    "name": "RTÉjr",
    "regionCode": "ie",
    "region": "Ireland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ie/rte:get_live_url"
  },
  {
    "id": "tg4",
    "name": "TG4",
    "regionCode": "ie",
    "region": "Ireland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ie/tg4:get_live_url"
  },
  {
    "id": "cula4",
    "name": "Cúla4",
    "regionCode": "ie",
    "region": "Ireland",
    "enabled": true,
    "resolver": "/resources/lib/channels/ie/cula4:get_live_url"
  },
  {
    "id": "la7",
    "name": "La7",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/la7:get_live_url",
    "xmltvId": "www.la7.it"
  },
  {
    "id": "rainews24",
    "name": "Rai News 24",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url"
  },
  {
    "id": "rai1",
    "name": "Rai 1",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "www.raiuno.rai.it"
  },
  {
    "id": "rai2",
    "name": "Rai 2",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "www.raidue.rai.it"
  },
  {
    "id": "rai3",
    "name": "Rai 3",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "www.raitre.rai.it"
  },
  {
    "id": "rai4",
    "name": "Rai 4",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "rai4.raisat.it"
  },
  {
    "id": "rai5",
    "name": "Rai 5",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "rai5.rai.it"
  },
  {
    "id": "raisportpiuhd",
    "name": "Rai Sport",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "raisport.guidatv.sky.it"
  },
  {
    "id": "raimovie",
    "name": "Rai Movie",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "raimovie.rai.it"
  },
  {
    "id": "raipremium",
    "name": "Rai Premium",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "raipremium.guidatv.sky.it"
  },
  {
    "id": "raiyoyo",
    "name": "Rai Yoyo",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "yoyo.raisat.it"
  },
  {
    "id": "raigulp",
    "name": "Rai Gulp",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "raigulp.rai.it"
  },
  {
    "id": "raistoria",
    "name": "Rai Storia",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "raistoria.rai.it"
  },
  {
    "id": "raiscuola",
    "name": "Rai Scuola",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/raiplay:get_live_url",
    "xmltvId": "raiscuola.rai.it"
  },
  {
    "id": "paramountchannel_it",
    "name": "Paramount Channel (IT)",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/paramountchannel_it:get_live_url"
  },
  {
    "id": "C5",
    "name": "Canale 5",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "I1",
    "name": "Italia 1",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "R4",
    "name": "Rete 4",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "LB",
    "name": "20",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "KA",
    "name": "La 5",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "I2",
    "name": "Italia 2",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "B6",
    "name": "Cine34",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "KQ",
    "name": "Mediaset Extra",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "FU",
    "name": "Focus",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "LT",
    "name": "Top Crime",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "KI",
    "name": "Iris",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "BP",
    "name": "Boing Plus",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "LA",
    "name": "Cartoonito",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "KF",
    "name": "TGCom",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "resolver": "/resources/lib/channels/it/mediaset:get_live_url"
  },
  {
    "id": "rtl",
    "name": "RTL 102.5 Radiovisione",
    "regionCode": "it",
    "region": "Italy",
    "enabled": true,
    "route": "/resources/lib/channels/it/rtl:list_lives"
  },
  {
    "id": "ntvnews24",
    "name": "日テレ News24",
    "regionCode": "jp",
    "region": "Japan",
    "enabled": true,
    "resolver": "/resources/lib/channels/jp/ntvnews24:get_live_url"
  },
  {
    "id": "qvc",
    "name": "QVC",
    "regionCode": "jp",
    "region": "Japan",
    "enabled": true,
    "resolver": "/resources/lib/channels/jp/qvc:get_live_url"
  },
  {
    "id": "weathernewsjp",
    "name": "株式会社ウェザーニューズ",
    "regionCode": "jp",
    "region": "Japan",
    "enabled": true,
    "resolver": "/resources/lib/channels/jp/weathernewsjp:get_live_url"
  },
  {
    "id": "LTV1",
    "name": "LRT TELEVIZIJA",
    "regionCode": "lt",
    "region": "Lithuania",
    "enabled": true,
    "resolver": "/resources/lib/channels/lt/lrt:get_live_url"
  },
  {
    "id": "LTV2",
    "name": "LRT PLIUS",
    "regionCode": "lt",
    "region": "Lithuania",
    "enabled": true,
    "resolver": "/resources/lib/channels/lt/lrt:get_live_url"
  },
  {
    "id": "WORLD",
    "name": "LRT LITUANICA",
    "regionCode": "lt",
    "region": "Lithuania",
    "enabled": true,
    "resolver": "/resources/lib/channels/lt/lrt:get_live_url"
  },
  {
    "id": "rtl",
    "name": "RTL",
    "regionCode": "lu",
    "region": "Luxembourg",
    "enabled": true,
    "resolver": "/resources/lib/channels/lu/rtl:get_live_url"
  },
  {
    "id": "rtl-zwee",
    "name": "RTL Zwee",
    "regionCode": "lu",
    "region": "Luxembourg",
    "enabled": true,
    "resolver": "/resources/lib/channels/lu/rtl:get_live_url"
  },
  {
    "id": "rtl-gold",
    "name": "RTL Gold",
    "regionCode": "lu",
    "region": "Luxembourg",
    "enabled": true,
    "resolver": "/resources/lib/channels/lu/rtl:get_live_url"
  },
  {
    "id": "radio",
    "name": "RTL Radio Lëtzebuerg",
    "regionCode": "lu",
    "region": "Luxembourg",
    "enabled": true,
    "resolver": "/resources/lib/channels/lu/rtl:get_live_url"
  },
  {
    "id": "rtl-today-radio",
    "name": "RTL Today Radio",
    "regionCode": "lu",
    "region": "Luxembourg",
    "enabled": true,
    "resolver": "/resources/lib/channels/lu/rtl:get_live_url"
  },
  {
    "id": "rtl-lx",
    "name": "RTL LX",
    "regionCode": "lu",
    "region": "Luxembourg",
    "enabled": true,
    "resolver": "/resources/lib/channels/lu/rtl:get_live_url"
  },
  {
    "id": "57",
    "name": "Al Aoula",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/snrt:get_live_url",
    "group": "Maroc"
  },
  {
    "id": "58",
    "name": "Al Aoula Laâyoune",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/snrt:get_live_url",
    "group": "Maroc"
  },
  {
    "id": "59",
    "name": "Arryadia",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/snrt:get_live_url",
    "group": "Maroc"
  },
  {
    "id": "60",
    "name": "Arryadia TNT",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/snrt:get_live_url",
    "group": "Maroc"
  },
  {
    "id": "66",
    "name": "Arryadia HD1",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/snrt:get_live_url",
    "group": "Maroc"
  },
  {
    "id": "61",
    "name": "Athaqafia",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/snrt:get_live_url",
    "group": "Maroc"
  },
  {
    "id": "62",
    "name": "Al Maghribia",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/snrt:get_live_url",
    "group": "Maroc"
  },
  {
    "id": "63",
    "name": "Assadissa",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/snrt:get_live_url",
    "group": "Maroc"
  },
  {
    "id": "64",
    "name": "Tamazight",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/snrt:get_live_url",
    "group": "Maroc"
  },
  {
    "id": "télémaroc",
    "name": "Télé Maroc",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/telemaroc:get_live_url"
  },
  {
    "id": "MEDI1TV Maghreb",
    "name": "Medi1 Maghreb",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/medi1:get_live_url"
  },
  {
    "id": "MEDI1TV Arabic",
    "name": "Medi1 Arabic",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/medi1:get_live_url"
  },
  {
    "id": "MEDI1TV Afrique",
    "name": "Medi1 Afrique",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/medi1:get_live_url"
  },
  {
    "id": "m24",
    "name": "M24",
    "regionCode": "ma",
    "region": "Morocco",
    "enabled": true,
    "resolver": "/resources/lib/channels/ma/m24:get_live_url"
  },
  {
    "id": "MPT 1",
    "name": "MPT1",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "MPT 2",
    "name": "MPT2",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "MPT 3",
    "name": "MPT3",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "MPT 4",
    "name": "MPT4",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "MPT 5",
    "name": "MPT5",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "СОБРАНИСКИ КАНАЛ",
    "name": "СОБРАНИСКИ КАНАЛ",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "МРТ 1 САТ",
    "name": "МРТ1 САТ",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "МРТ 2 САТ",
    "name": "МРТ2 САТ",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "МАКЕДОНСКО РАДИО 1",
    "name": "MАКЕДОНСКО РАДИО1",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "МАКЕДОНСКО РАДИО 2",
    "name": "MАКЕДОНСКО РАДИО2",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "МАКЕДОНСКО РАДИО 3",
    "name": "MАКЕДОНСКО РАДИО3",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "МАКЕДОНСКО РАДИО САТ",
    "name": "MАКЕДОНСКО РМАКЕДОНСКО РАДИО САТ",
    "regionCode": "mk",
    "region": "North Macedonia",
    "enabled": true,
    "resolver": "/resources/lib/channels/mk/mpt:get_live_url"
  },
  {
    "id": "npo-1",
    "name": "NPO 1",
    "regionCode": "nl",
    "region": "Netherlands",
    "enabled": true,
    "resolver": "/resources/lib/channels/nl/npo:get_live_url"
  },
  {
    "id": "npo-2",
    "name": "NPO 2",
    "regionCode": "nl",
    "region": "Netherlands",
    "enabled": true,
    "resolver": "/resources/lib/channels/nl/npo:get_live_url"
  },
  {
    "id": "npo-zapp",
    "name": "NPO Zapp",
    "regionCode": "nl",
    "region": "Netherlands",
    "enabled": true,
    "resolver": "/resources/lib/channels/nl/npo:get_live_url"
  },
  {
    "id": "npo-1-extra",
    "name": "NPO 1 Extra",
    "regionCode": "nl",
    "region": "Netherlands",
    "enabled": true,
    "resolver": "/resources/lib/channels/nl/npo:get_live_url"
  },
  {
    "id": "npo-2-extra",
    "name": "NPO 2 Extra",
    "regionCode": "nl",
    "region": "Netherlands",
    "enabled": true,
    "resolver": "/resources/lib/channels/nl/npo:get_live_url"
  },
  {
    "id": "npo-zappelin-extra",
    "name": "NPO Zappelin Extra",
    "regionCode": "nl",
    "region": "Netherlands",
    "enabled": true,
    "resolver": "/resources/lib/channels/nl/npo:get_live_url"
  },
  {
    "id": "npo-nieuws",
    "name": "NPO Nieuws",
    "regionCode": "nl",
    "region": "Netherlands",
    "enabled": true,
    "resolver": "/resources/lib/channels/nl/npo:get_live_url"
  },
  {
    "id": "npo-politiek",
    "name": "NPO Politiek",
    "regionCode": "nl",
    "region": "Netherlands",
    "enabled": true,
    "resolver": "/resources/lib/channels/nl/npo:get_live_url"
  },
  {
    "id": "at5",
    "name": "AT5",
    "regionCode": "nl",
    "region": "Netherlands",
    "enabled": true,
    "resolver": "/resources/lib/channels/nl/at5:get_live_url"
  },
  {
    "id": "ob",
    "name": "Omroep Brabant",
    "regionCode": "nl",
    "region": "Netherlands",
    "enabled": true,
    "resolver": "/resources/lib/channels/nl/ob:get_live_url"
  },
  {
    "id": "atv",
    "name": "ATV",
    "regionCode": "pe",
    "region": "Peru",
    "enabled": true,
    "resolver": "/resources/lib/channels/pe/atv:get_live_url"
  },
  {
    "id": "atvmas",
    "name": "ATV+",
    "regionCode": "pe",
    "region": "Peru",
    "enabled": true,
    "resolver": "/resources/lib/channels/pe/atv:get_live_url"
  },
  {
    "id": "enlace",
    "name": "Enlace",
    "regionCode": "pe",
    "region": "Peru",
    "enabled": true,
    "resolver": "/resources/lib/channels/pe/enlace:get_live_url"
  },
  {
    "id": "panamericana",
    "name": "Panamericana TV",
    "regionCode": "pe",
    "region": "Peru",
    "enabled": true,
    "resolver": "/resources/lib/channels/pe/panamericana:get_live_url"
  },
  {
    "id": "tvp1",
    "name": "TVP 1",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_live_url",
    "xmltvId": "TVP1.pl"
  },
  {
    "id": "tvp2",
    "name": "TVP 2",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_live_url",
    "xmltvId": "TVP2.pl"
  },
  {
    "id": "tvp3",
    "name": "TVP 3",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_live_url",
    "xmltvId": "TVP3Bialystok.pl",
    "options": [
      "Białystok",
      "Bydgoszcz",
      "Gdańsk",
      "Gorzów Wielkopolski",
      "Katowice",
      "Kielce",
      "Kraków",
      "Lublin",
      "Łódź",
      "Olsztyn",
      "Opole",
      "Poznań",
      "Rzeszów",
      "Szczecin",
      "Warszawa",
      "Wrocław"
    ]
  },
  {
    "id": "tvpinfo",
    "name": "TVP Info",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_live_url",
    "xmltvId": "TVPInfo.pl"
  },
  {
    "id": "tvpworld",
    "name": "TVP World",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_live_url",
    "xmltvId": "TVPWorld.pl"
  },
  {
    "id": "tvppolonia",
    "name": "TVP Polonia",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_live_url",
    "xmltvId": "TVPPolonia.pl"
  },
  {
    "id": "tvpwilno",
    "name": "TVP Wilno",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_live_url",
    "xmltvId": "TVPWilno.pl"
  },
  {
    "id": "tvpalfa",
    "name": "TVP Alfa",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_live_url",
    "xmltvId": "AlfaTVP.pl"
  },
  {
    "id": "tvpabc",
    "name": "TVP ABC",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPABC.pl"
  },
  {
    "id": "tvpabc2",
    "name": "TVP ABC 2",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPABC2.pl"
  },
  {
    "id": "tvpkryminaly",
    "name": "TVP Kryminały",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPKryminaly.pl"
  },
  {
    "id": "tvpmilosc",
    "name": "TVP Miłość",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPMilosc.pl"
  },
  {
    "id": "tvpmuzyka",
    "name": "TVP Muzyka i Koncerty",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPMuzykaiKoncerty.pl"
  },
  {
    "id": "tvpkultura",
    "name": "TVP Kultura",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPKultura.pl"
  },
  {
    "id": "tvpkobieta",
    "name": "TVP Kobieta",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPKobieta.pl"
  },
  {
    "id": "tvpsport",
    "name": "TVP Sport",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPSport.pl"
  },
  {
    "id": "tvphistoria",
    "name": "TVP Historia",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPHistoria.pl"
  },
  {
    "id": "tvpdokument",
    "name": "TVP Dokument",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPDokument.pl"
  },
  {
    "id": "tvpnauka",
    "name": "TVP Nauka",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPNauka.pl"
  },
  {
    "id": "tvprozrywka",
    "name": "TVP Rozrywka",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPRozrywka.pl"
  },
  {
    "id": "tvphistoria2",
    "name": "TVP Historia 2",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPHistoria2.pl"
  },
  {
    "id": "tvpkultura2",
    "name": "TVP Kultura 2",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPKultura2.pl"
  },
  {
    "id": "belsat",
    "name": "Belsat",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "BelsatTV.pl"
  },
  {
    "id": "tvpsejm",
    "name": "TVP Parlament Sejm",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPParlamentSejm.pl"
  },
  {
    "id": "tvpsenat",
    "name": "TVP Parlament Senat",
    "regionCode": "pl",
    "region": "Poland",
    "enabled": true,
    "resolver": "/resources/lib/channels/pl/tvp:get_vod_live_url",
    "xmltvId": "TVPParlamentSenat.pl"
  },
  {
    "id": "atomicacademytv",
    "name": "Atomic Academy TV",
    "regionCode": "ro",
    "region": "Romania",
    "enabled": true,
    "resolver": "/resources/lib/channels/ro/atomic:get_live_url",
    "group": "Atomic",
    "xmltvId": "AtomicAcademyTV.ro@SD"
  },
  {
    "id": "atomictv",
    "name": "Atomic TV",
    "regionCode": "ro",
    "region": "Romania",
    "enabled": true,
    "resolver": "/resources/lib/channels/ro/atomic:get_live_url",
    "group": "Atomic",
    "xmltvId": "AtomicTV.ro@SD"
  },
  {
    "id": "banat-tv",
    "name": "Banat TV",
    "regionCode": "ro",
    "region": "Romania",
    "enabled": true,
    "resolver": "/resources/lib/channels/ro/regional:get_live_url",
    "group": "Regional",
    "xmltvId": "BanatTV.ro@SD"
  },
  {
    "id": "387238",
    "name": "MBC1",
    "regionCode": "sa",
    "region": "Saudi Arabia",
    "enabled": true,
    "resolver": "/resources/lib/channels/sa/shahid:get_live_url"
  },
  {
    "id": "400917",
    "name": "MBC2",
    "regionCode": "sa",
    "region": "Saudi Arabia",
    "enabled": true,
    "resolver": "/resources/lib/channels/sa/shahid:get_live_url"
  },
  {
    "id": "409385",
    "name": "MBC3",
    "regionCode": "sa",
    "region": "Saudi Arabia",
    "enabled": true,
    "resolver": "/resources/lib/channels/sa/shahid:get_live_url"
  },
  {
    "id": "400919",
    "name": "MBC4",
    "regionCode": "sa",
    "region": "Saudi Arabia",
    "enabled": true,
    "resolver": "/resources/lib/channels/sa/shahid:get_live_url"
  },
  {
    "id": "cna",
    "name": "Channel News Asia",
    "regionCode": "sg",
    "region": "Singapore",
    "enabled": true,
    "resolver": "/resources/lib/channels/sg/cna:get_live_url"
  },
  {
    "id": "slo1",
    "name": "TV SLO 1",
    "regionCode": "si",
    "region": "Slovenia",
    "enabled": true,
    "resolver": "/resources/lib/channels/si/rtvslo:get_live_url"
  },
  {
    "id": "slo2",
    "name": "TV SLO 2",
    "regionCode": "si",
    "region": "Slovenia",
    "enabled": true,
    "resolver": "/resources/lib/channels/si/rtvslo:get_live_url"
  },
  {
    "id": "slo3",
    "name": "TV SLO 3",
    "regionCode": "si",
    "region": "Slovenia",
    "enabled": true,
    "resolver": "/resources/lib/channels/si/rtvslo:get_live_url"
  },
  {
    "id": "kp1",
    "name": "Koper",
    "regionCode": "si",
    "region": "Slovenia",
    "enabled": true,
    "resolver": "/resources/lib/channels/si/rtvslo:get_live_url"
  },
  {
    "id": "mb1",
    "name": "Maribor",
    "regionCode": "si",
    "region": "Slovenia",
    "enabled": true,
    "resolver": "/resources/lib/channels/si/rtvslo:get_live_url"
  },
  {
    "id": "mmctv",
    "name": "MMC",
    "regionCode": "si",
    "region": "Slovenia",
    "enabled": true,
    "resolver": "/resources/lib/channels/si/rtvslo:get_live_url"
  },
  {
    "id": "joj",
    "name": "JOJ.sk",
    "regionCode": "sk",
    "region": "Slovakia",
    "enabled": true,
    "resolver": "/resources/lib/channels/sk/joj:get_live_url",
    "group": "Slovakia"
  },
  {
    "id": "jojplus",
    "name": "Televízia PLUS",
    "regionCode": "sk",
    "region": "Slovakia",
    "enabled": true,
    "resolver": "/resources/lib/channels/sk/joj:get_live_url",
    "group": "Slovakia"
  },
  {
    "id": "jojwau",
    "name": "Televízia WAU",
    "regionCode": "sk",
    "region": "Slovakia",
    "enabled": true,
    "resolver": "/resources/lib/channels/sk/joj:get_live_url",
    "group": "Slovakia"
  },
  {
    "id": "jojfamily",
    "name": "JOJ Family",
    "regionCode": "sk",
    "region": "Slovakia",
    "enabled": true,
    "resolver": "/resources/lib/channels/sk/joj:get_live_url",
    "group": "Slovakia"
  },
  {
    "id": "elhiwarettounsi",
    "name": "Elhiwar Ettounsi",
    "regionCode": "tn",
    "region": "Tunisia",
    "enabled": true,
    "resolver": "/resources/lib/channels/tn/elhiwarettounsi:get_live_url"
  },
  {
    "id": "nessma",
    "name": "نسمة تي في",
    "regionCode": "tn",
    "region": "Tunisia",
    "enabled": true,
    "resolver": "/resources/lib/channels/tn/nessma:get_live_url"
  },
  {
    "id": "watania1",
    "name": "التلفزة التونسية الوطنية 1",
    "regionCode": "tn",
    "region": "Tunisia",
    "enabled": true,
    "resolver": "/resources/lib/channels/tn/watania:get_live_url"
  },
  {
    "id": "watania2",
    "name": "التلفزة التونسية الوطنية 2",
    "regionCode": "tn",
    "region": "Tunisia",
    "enabled": true,
    "resolver": "/resources/lib/channels/tn/watania:get_live_url"
  },
  {
    "id": "24tv",
    "name": "24 TV",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/24tv:get_live_url"
  },
  {
    "id": "360tv",
    "name": "360 TV",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/360tv:get_live_url"
  },
  {
    "id": "a2tv",
    "name": "a2",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/turkuvaz:get_live_url"
  },
  {
    "id": "ahaberhd",
    "name": "A Haber",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/turkuvaz:get_live_url"
  },
  {
    "id": "aparahd",
    "name": "A Para",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/turkuvaz:get_live_url"
  },
  {
    "id": "asporhd",
    "name": "A Spor",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/turkuvaz:get_live_url"
  },
  {
    "id": "atvhd",
    "name": "atv",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/turkuvaz:get_live_url"
  },
  {
    "id": "atvavrupa",
    "name": "atv Avrupa",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/turkuvaz:get_live_url"
  },
  {
    "id": "beyaz",
    "name": "Beyaz TV",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/beyaz:get_live_url"
  },
  {
    "id": "bloomberght",
    "name": "Bloomberg HT",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/cinergroup:get_live_url"
  },
  {
    "id": "cine5",
    "name": "Cine5",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/cine5:get_live_url"
  },
  {
    "id": "cnnturk",
    "name": "CNN TURK",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/cnnturk:get_live_url"
  },
  {
    "id": "dmax",
    "name": "DMAX",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/dogus:get_live_url"
  },
  {
    "id": "eurod",
    "name": "Euro D",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/dogan:get_live_url"
  },
  {
    "id": "eurostar",
    "name": "Euro Star",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/eurostar:get_live_url"
  },
  {
    "id": "fox",
    "name": "FOX",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/fox:get_live_url"
  },
  {
    "id": "haberglobal",
    "name": "Haber Global",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/haberglobal:get_live_url"
  },
  {
    "id": "haberturk",
    "name": "Haber Türk",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/cinergroup:get_live_url"
  },
  {
    "id": "kanal7",
    "name": "Kanal 7",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/kanal7:get_live_url"
  },
  {
    "id": "kanal7avrupa",
    "name": "Kanal 7 Avrupa",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/kanal7:get_live_url"
  },
  {
    "id": "kanald",
    "name": "Kanal D",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/dogan:get_live_url"
  },
  {
    "id": "minikagococuk",
    "name": "Minika Çocuk",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/turkuvaz:get_live_url"
  },
  {
    "id": "minikago",
    "name": "Minika Go",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/turkuvaz:get_live_url"
  },
  {
    "id": "ntv",
    "name": "NTV",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/ntv:get_live_url"
  },
  {
    "id": "showtv",
    "name": "Show TV",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/cinergroup:get_live_url"
  },
  {
    "id": "showmax",
    "name": "Show MAX",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/cinergroup:get_live_url"
  },
  {
    "id": "showturk",
    "name": "Show Türk",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/cinergroup:get_live_url"
  },
  {
    "id": "star",
    "name": "Star TV",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/star:get_live_url"
  },
  {
    "id": "tele1",
    "name": "Tele 1",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/tele1:get_live_url"
  },
  {
    "id": "teve2",
    "name": "Teve2",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/teve2:get_live_url"
  },
  {
    "id": "tlc",
    "name": "TLC",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/dogus:get_live_url"
  },
  {
    "id": "trt1",
    "name": "TRT 1",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/trt:get_live_url"
  },
  {
    "id": "trt2",
    "name": "TRT 2",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/trt:get_live_url"
  },
  {
    "id": "trtavaz",
    "name": "TRT Avaz",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/trt:get_live_url"
  },
  {
    "id": "trtbelgesel",
    "name": "TRT Belgesel",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/trt:get_live_url"
  },
  {
    "id": "trtcocuk",
    "name": "TRT Çocuk",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/trt:get_live_url"
  },
  {
    "id": "trthaber",
    "name": "TRT Haber",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/trt:get_live_url"
  },
  {
    "id": "tv5",
    "name": "TV 5",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/tv5:get_live_url"
  },
  {
    "id": "tv8",
    "name": "TV 8",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/tv8:get_live_url"
  },
  {
    "id": "tv8int",
    "name": "TV 8 Int",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/tv8:get_live_url"
  },
  {
    "id": "tvnet",
    "name": "Tvnet",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/tvnet:get_live_url"
  },
  {
    "id": "ulke",
    "name": "Ulke TV",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/ulke:get_live_url"
  },
  {
    "id": "vavtv",
    "name": "Vav TV",
    "regionCode": "tr",
    "region": "Turkey",
    "enabled": true,
    "resolver": "/resources/lib/channels/tr/turkuvaz:get_live_url"
  },
  {
    "id": "blaze",
    "name": "Blaze",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/blaze:get_live_url",
    "xmltvId": "64.freeview.co.uk"
  },
  {
    "id": "dave",
    "name": "U&Dave",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/uktvplay:get_live_url",
    "xmltvId": "19.freeview.co.uk"
  },
  {
    "id": "yesterday",
    "name": "U&Yesterday",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/uktvplay:get_live_url",
    "xmltvId": "27.freeview.co.uk"
  },
  {
    "id": "drama",
    "name": "U&Drama",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/uktvplay:get_live_url",
    "xmltvId": "20.freeview.co.uk"
  },
  {
    "id": "skynews",
    "name": "Sky News",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/sky:get_live_url",
    "xmltvId": "233.freeview.co.uk"
  },
  {
    "id": "stv",
    "name": "STV",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/stv:get_live_url",
    "xmltvId": "103.freeview.co.uk"
  },
  {
    "id": "stv-plus-1",
    "name": "STV +1",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/stv:get_live_url",
    "xmltvId": "35.freeview.co.uk"
  },
  {
    "id": "C4",
    "name": "Channel 4",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/channel4:get_live_url",
    "xmltvId": "4.freeview.co.uk"
  },
  {
    "id": "E4",
    "name": "E4",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/channel4:get_live_url",
    "xmltvId": "13.freeview.co.uk"
  },
  {
    "id": "M4",
    "name": "More4",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/channel4:get_live_url",
    "xmltvId": "18.freeview.co.uk"
  },
  {
    "id": "F4",
    "name": "Film4",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/channel4:get_live_url",
    "xmltvId": "14.freeview.co.uk"
  },
  {
    "id": "4S",
    "name": "4seven",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/channel4:get_live_url",
    "xmltvId": "49.freeview.co.uk"
  },
  {
    "id": "birminghamlocal",
    "name": "Birmingham Local TV",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/uklocaltv:get_live_url"
  },
  {
    "id": "bristollocal",
    "name": "Bristol Local TV",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/uklocaltv:get_live_url"
  },
  {
    "id": "cardifflocal",
    "name": "Cardiff Local TV",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/uklocaltv:get_live_url"
  },
  {
    "id": "leedslocal",
    "name": "Leeds Local TV",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/uklocaltv:get_live_url"
  },
  {
    "id": "liverpoollocal",
    "name": "Liverpool Local TV",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/uklocaltv:get_live_url"
  },
  {
    "id": "northwaleslocal",
    "name": "North Wales Local TV",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/uklocaltv:get_live_url"
  },
  {
    "id": "teessidelocal",
    "name": "Teesside Local TV",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/uklocaltv:get_live_url"
  },
  {
    "id": "twlocal",
    "name": "Tyne & Wear Local TV",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/uklocaltv:get_live_url"
  },
  {
    "id": "really",
    "name": "Really",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/discoveryplus:get_live_url",
    "xmltvId": "17.freeview.co.uk"
  },
  {
    "id": "food-network",
    "name": "Food Network",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/discoveryplus:get_live_url",
    "xmltvId": "43.freeview.co.uk"
  },
  {
    "id": "dmax",
    "name": "DMAX",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/discoveryplus:get_live_url",
    "xmltvId": "39.freeview.co.uk"
  },
  {
    "id": "home",
    "name": "HGTV",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/discoveryplus:get_live_url",
    "xmltvId": "44.freeview.co.uk"
  },
  {
    "id": "quest",
    "name": "Quest",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/discoveryplus:get_live_url",
    "xmltvId": "12.freeview.co.uk"
  },
  {
    "id": "quest-red",
    "name": "Quest RED",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": false,
    "resolver": "/resources/lib/channels/uk/discoveryplus:get_live_url",
    "xmltvId": "40.freeview.co.uk"
  },
  {
    "id": "C5",
    "name": "5",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "5.freeview.co.uk"
  },
  {
    "id": "C6",
    "name": "5 Star",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "32.freeview.co.uk"
  },
  {
    "id": "C7",
    "name": "5 USA",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "21.freeview.co.uk"
  },
  {
    "id": "C0",
    "name": "5 Action",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "46.freeview.co.uk"
  },
  {
    "id": "C8",
    "name": "5 Drama",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "33.freeview.co.uk"
  },
  {
    "id": "C5CH02",
    "name": "5 Police Interceptors",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH02"
  },
  {
    "id": "C5CH01",
    "name": "5 Cops",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH01"
  },
  {
    "id": "C5CH18",
    "name": "5 Christmas In Summer",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH18"
  },
  {
    "id": "C5CH16",
    "name": "5 Movies",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH16"
  },
  {
    "id": "C5CH05",
    "name": "5 Bargain-Loving Brits",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH05"
  },
  {
    "id": "C5CH07",
    "name": "5 A&E",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH07"
  },
  {
    "id": "C5CH10",
    "name": "5 Crime",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH10"
  },
  {
    "id": "C5CH04",
    "name": "5 Medical",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH04"
  },
  {
    "id": "C5CH03",
    "name": "5 Trucking Hell",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH03"
  },
  {
    "id": "C5CH06",
    "name": "5 Yorkshire Vet",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH06"
  },
  {
    "id": "C5CH09",
    "name": "5 History",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH09"
  },
  {
    "id": "C5CH14",
    "name": "MTV Reality",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH14"
  },
  {
    "id": "C5CH11",
    "name": "Milkshake!",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "C5CH11"
  },
  {
    "id": "3P-HEARST-FAST-01",
    "name": "Inside Crime",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "3P-HEARST-FAST-01"
  },
  {
    "id": "3P-HEARST-FAST-02",
    "name": "Mystery TV",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "3P-HEARST-FAST-02"
  },
  {
    "id": "3P-AMC-FAST-03",
    "name": "True Crime UK",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "3P-AMC-FAST-03"
  },
  {
    "id": "3P-AMC-FAST-04",
    "name": "Love After Lockup",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "3P-AMC-FAST-04"
  },
  {
    "id": "3P-AMC-FAST-01",
    "name": "AMC Reality",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "3P-AMC-FAST-01"
  },
  {
    "id": "3P-AMC-FAST-02",
    "name": "AMC Cupid",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/my5:get_live_url",
    "xmltvId": "3P-AMC-FAST-02"
  },
  {
    "id": "great-romance",
    "name": "Great! Christmas",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/stv:get_live_url",
    "xmltvId": "GREATromance.uk"
  },
  {
    "id": "great-mystery",
    "name": "Great! Mystery",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/stv:get_live_url",
    "xmltvId": "GREATmystery.uk"
  },
  {
    "id": "great-movies",
    "name": "Great! Movies",
    "regionCode": "uk",
    "region": "United Kingdom",
    "enabled": true,
    "resolver": "/resources/lib/channels/uk/stv:get_live_url",
    "xmltvId": "GREATmovies.uk"
  },
  {
    "id": "cbsnews",
    "name": "CBS News",
    "regionCode": "us",
    "region": "United States",
    "enabled": true,
    "resolver": "/resources/lib/channels/us/cbsnews:get_live_url"
  },
  {
    "id": "tbd",
    "name": "TBD",
    "regionCode": "us",
    "region": "United States",
    "enabled": true,
    "resolver": "/resources/lib/channels/us/tbd:get_live_url"
  },
  {
    "id": "abcnews",
    "name": "ABC News",
    "regionCode": "us",
    "region": "United States",
    "enabled": true,
    "resolver": "/resources/lib/channels/us/abcnews:get_live_url"
  },
  {
    "id": "pbskids",
    "name": "PBS Kids",
    "regionCode": "us",
    "region": "United States",
    "enabled": true,
    "resolver": "/resources/lib/channels/us/pbskids:get_live_url"
  },
  {
    "id": "venezolana",
    "name": "Venezolana",
    "regionCode": "ve",
    "region": "Venezuela",
    "enabled": true,
    "resolver": "/resources/lib/channels/ve/venezolana:get_live_url"
  },
  {
    "id": "france24",
    "name": "France 24",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/france24:get_live_url",
    "xmltvId": "C529.api.telerama.fr",
    "options": [
      "FR",
      "EN",
      "AR"
    ]
  },
  {
    "id": "euronews",
    "name": "Euronews",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/euronews:get_live_url",
    "xmltvId": "C140.api.telerama.fr",
    "options": [
      "FR",
      "EN",
      "AR",
      "IT",
      "ES",
      "PL",
      "PT",
      "RU",
      "RO",
      "TR",
      "FA",
      "GR",
      "HU",
      "BG"
    ]
  },
  {
    "id": "tv5mondeinfo",
    "name": "TV5Monde Info",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/tv5monde:get_live_url"
  },
  {
    "id": "nhkworld",
    "name": "NHK World",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/nhkworld:get_live_url"
  },
  {
    "id": "channelnewsasia",
    "name": "Channel NewsAsia",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/channelnewsasia:get_live_url"
  },
  {
    "id": "africa24",
    "name": "Africa 24",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/africa24:get_live_url"
  },
  {
    "id": "cgtn",
    "name": "CGTN",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/cgtn:get_live_url"
  },
  {
    "id": "aljazeera",
    "name": "Aljazeera",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/aljazeera:get_live_url"
  },
  {
    "id": "rt",
    "name": "RT",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/rt:get_live_url"
  },
  {
    "id": "eptw",
    "name": "EPT World",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/eptworld:get_live_url"
  },
  {
    "id": "arte",
    "name": "Arte",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/arte:get_live_url",
    "group": "France TNT",
    "xmltvId": "C111.api.telerama.fr",
    "options": [
      "FR",
      "DE"
    ]
  },
  {
    "id": "tv5mondefbs",
    "name": "TV5Monde France Belgique Suisse",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/tv5monde:get_live_url",
    "xmltvId": "C205.api.telerama.fr"
  },
  {
    "id": "tivi5monde",
    "name": "Tivi 5Monde",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/tivi5monde:get_live_url"
  },
  {
    "id": "bvn",
    "name": "BVN",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/bvn:get_live_url"
  },
  {
    "id": "icitelevision",
    "name": "ICI Télévision",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/icitelevision:get_live_url"
  },
  {
    "id": "dw",
    "name": "DW",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/dw:get_live_url",
    "xmltvId": "C61.api.telerama.fr",
    "options": [
      "EN",
      "AR"
    ]
  },
  {
    "id": "arirang",
    "name": "Arirang (아리랑)",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/arirang:get_live_url"
  },
  {
    "id": "cgtndocumentary",
    "name": "CGTN Documentary",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/cgtn:get_live_url"
  },
  {
    "id": "afriquemedia",
    "name": "Afrique Media",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/afriquemedia:get_live_url"
  },
  {
    "id": "qvc",
    "name": "QVC",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/qvc:get_live_url"
  },
  {
    "id": "failarmy",
    "name": "Fail Army",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/failarmy:get_live_url"
  },
  {
    "id": "petcollective",
    "name": "The Pet Collective",
    "regionCode": "wo",
    "region": "Worldwide",
    "enabled": true,
    "resolver": "/resources/lib/channels/wo/petcollective:get_live_url"
  }
];
