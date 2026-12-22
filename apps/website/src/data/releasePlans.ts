// Positions are node centres in the 1000-unit desktop and 360-unit phone layouts.
// Connections start and finish just under the edges of the cards.
type Point = [number, number];
interface Node {
  title: string;
  detail?: string;
  group?: string;
  delivery?: boolean;
  icon: string;
  wide: Point;
  phone: Point;
}
interface Edge {
  from: string;
  to: string;
  wide: string;
  phone: string;
}
interface Plan {
  overview: {
    icon: string;
    summary?: string;
    bridge?: string;
    junctions?: { wide: Point[]; phone: Point[] };
    nodes: Record<string, Node>;
    stages: Edge[][];
  };
  name: string;
  launch?: boolean;
  summary: string;
  nodes: Record<string, Node>;
  stages: Edge[][];
  junctions?: { wide: Point[]; phone: Point[] };
}

export const releasePlans: Plan[] = [
  {
    name: "Construct 3",
    overview: {
      icon: "/providers/construct.webp",
      summary:
        "Construct exports the game for Poki. Electron builds the desktop game for Steam and bundles the three builds for the itch.io playtest.",
      nodes: {
        source: { title: "Game.c3p", icon: "construct.webp", wide: [190, 26], phone: [80, 24] },
        web: { title: "Web export", icon: "mark", wide: [500, 26], phone: [80, 86] },
        poki: {
          title: "Poki",
          icon: "poki-icon.webp",
          wide: [810, 26],
          phone: [280, 86],
          delivery: true,
        },
        electron: {
          title: "Electron",
          detail: "3 desktop builds",
          icon: "electron.webp",
          wide: [500, 90],
          phone: [80, 148],
        },
        steam: {
          title: "Steam",
          detail: "Main game",
          icon: "steam.webp",
          wide: [810, 90],
          phone: [280, 148],
          delivery: true,
        },
        bundle: {
          title: "Bundle",
          detail: "3 builds",
          icon: "zip",
          wide: [500, 154],
          phone: [80, 210],
        },
        itch: {
          title: "itch.io",
          detail: "Playtest",
          icon: "itch-icon.webp",
          wide: [810, 154],
          phone: [280, 210],
          delivery: true,
        },
      },
      stages: [
        [{ from: "source", to: "web", wide: "M284 26 H406", phone: "M80 44 V66" }],
        [
          { from: "web", to: "poki", wide: "M594 26 H716", phone: "M155 86 H205" },
          { from: "web", to: "electron", wide: "M500 48 V68", phone: "M80 106 V128" },
        ],
        [
          { from: "electron", to: "steam", wide: "M594 90 H716", phone: "M155 148 H205" },
          { from: "electron", to: "bundle", wide: "M500 112 V132", phone: "M80 168 V190" },
        ],
        [{ from: "bundle", to: "itch", wide: "M594 154 H716", phone: "M155 210 H205" }],
      ],
    },
    launch: true,
    summary:
      "Construct exports Game.c3p for Poki and Electron. Windows and Linux go to Steam prod and Steam Demo. Both use the same macOS folder. The three desktop builds also go to itch.io playtest and Local ZIP in one bundle.",
    nodes: {
      source: {
        title: "Game.c3p",
        detail: "Source",
        icon: "construct.webp",
        wide: [75, 102],
        phone: [80, 26],
      },
      build: {
        title: "Construct",
        detail: "Web export",
        icon: "construct.webp",
        wide: [251, 102],
        phone: [280, 26],
      },
      poki: {
        title: "Poki",
        detail: "Web",
        icon: "poki-icon.webp",
        wide: [903, 21],
        phone: [280, 98],
        delivery: true,
      },
      electron: {
        title: "Electron",
        detail: "Desktop",
        icon: "electron.webp",
        wide: [315, 261],
        phone: [80, 98],
      },
      windows: { title: "Windows", icon: "windows", wide: [509, 135], phone: [92, 168] },
      linux: { title: "Linux", icon: "linux", wide: [509, 200], phone: [92, 219] },
      mac: { title: "macOS", icon: "apple", wide: [509, 265], phone: [92, 270] },
      macFolder: {
        title: "macOS",
        detail: "Folder",
        icon: "folder",
        wide: [690, 265],
        phone: [92, 334],
      },
      prodWin: {
        title: "Windows x64",
        icon: "windows",
        wide: [903, 90],
        phone: [280, 184],
        group: "Steam prod",
        delivery: true,
      },
      prodLinux: {
        title: "Linux x64",
        icon: "linux",
        wide: [903, 127],
        phone: [280, 222],
        group: "Steam prod",
        delivery: true,
      },
      prodMac: {
        title: "macOS",
        icon: "apple",
        wide: [903, 164],
        phone: [280, 260],
        group: "Steam prod",
        delivery: true,
      },
      demoWin: {
        title: "Windows x64",
        icon: "windows",
        wide: [903, 232],
        phone: [280, 329],
        group: "Steam Demo",
        delivery: true,
      },
      demoLinux: {
        title: "Linux x64",
        icon: "linux",
        wide: [903, 269],
        phone: [280, 367],
        group: "Steam Demo",
        delivery: true,
      },
      demoMac: {
        title: "macOS",
        icon: "apple",
        wide: [903, 306],
        phone: [280, 405],
        group: "Steam Demo",
        delivery: true,
      },
      bundle: {
        title: "Bundle",
        detail: "3 inputs",
        icon: "zip",
        wide: [690, 350],
        phone: [88, 464],
      },
      itch: {
        title: "itch.io",
        detail: "playtest",
        icon: "itch-icon.webp",
        wide: [903, 349],
        phone: [280, 464],
        delivery: true,
      },
      local: {
        title: "Local ZIP",
        icon: "zip",
        wide: [903, 392],
        phone: [280, 518],
        delivery: true,
      },
    },
    stages: [
      [{ from: "source", to: "build", wide: "M145 102 H180", phone: "M155 26 H205" }],
      [
        { from: "build", to: "poki", wide: "M320 102 H363 V21 H820", phone: "M280 45 V80" },
        { from: "build", to: "electron", wide: "M251 121 V246", phone: "M280 45 V62 H80 V80" },
      ],
      [
        {
          from: "electron",
          to: "windows",
          wide: "M385 261 H415 V135 H446",
          phone: "M80 117 V134 H8 V168 H27",
        },
        {
          from: "electron",
          to: "linux",
          wide: "M385 261 H415 V200 H446",
          phone: "M80 117 V134 H8 V219 H27",
        },
        {
          from: "electron",
          to: "mac",
          wide: "M385 261 H415 V265 H446",
          phone: "M80 117 V134 H8 V270 H27",
        },
      ],
      [
        { from: "mac", to: "macFolder", wide: "M574 265 H625", phone: "M92 288 V316" },
        {
          from: "windows",
          to: "bundle",
          wide: "M574 135 H600 V350 H625",
          phone: "M157 168 H175 V413 H88 V446",
        },
        {
          from: "linux",
          to: "bundle",
          wide: "M574 200 H600 V350 H625",
          phone: "M157 219 H175 V413 H88 V446",
        },
        {
          from: "mac",
          to: "bundle",
          wide: "M574 265 H600 V350 H625",
          phone: "M157 270 H175 V413 H88 V446",
        },
      ],
      [
        {
          from: "windows",
          to: "prodWin",
          wide: "M574 135 H785 V90 H820",
          phone: "M157 168 H191 V184 H210",
        },
        {
          from: "linux",
          to: "prodLinux",
          wide: "M574 200 H785 V127 H820",
          phone: "M157 219 H191 V222 H210",
        },
        {
          from: "macFolder",
          to: "prodMac",
          wide: "M755 265 H785 V164 H820",
          phone: "M157 334 H168 Q175 320 182 334 H191 V260 H210",
        },
        { from: "bundle", to: "itch", wide: "M755 350 H785 V349 H820", phone: "M153 464 H210" },
      ],
      [
        {
          from: "windows",
          to: "demoWin",
          wide: "M574 135 H785 V232 H820",
          phone: "M157 168 H191 V329 H210",
        },
        {
          from: "linux",
          to: "demoLinux",
          wide: "M574 200 H785 V269 H820",
          phone: "M157 219 H191 V367 H210",
        },
        {
          from: "macFolder",
          to: "demoMac",
          wide: "M755 265 H785 V306 H820",
          phone: "M157 334 H168 Q175 320 182 334 H191 V405 H210",
        },
        {
          from: "bundle",
          to: "local",
          wide: "M755 350 H785 V392 H820",
          phone: "M153 464 H191 V518 H210",
        },
      ],
    ],
    junctions: {
      wide: [
        [415, 135],
        [415, 200],
        [415, 263],
        [600, 135],
        [600, 200],
        [600, 265],
        [600, 350],
        [785, 90],
        [785, 127],
        [785, 135],
        [785, 164],
        [785, 200],
        [785, 232],
        [785, 267],
        [785, 306],
        [785, 350],
      ],
      phone: [
        [280, 62],
        [8, 168],
        [8, 219],
        [8, 270],
        [175, 168],
        [175, 219],
        [175, 270],
        [191, 168],
        [191, 184],
        [191, 219],
        [191, 260],
        [191, 332],
        [191, 367],
        [191, 405],
        [191, 464],
      ],
    },
  },
  {
    name: "Godot",
    overview: {
      icon: "/providers/godot.svg",
      bridge: "M530 82 C543 82 543 98 530 98",
      junctions: {
        wide: [
          [230, 58],
          [530, 26],
          [490, 90],
          [530, 124],
        ],
        phone: [
          [180, 55],
          [180, 86],
        ],
      },
      nodes: {
        source: { title: "Godot", icon: "godot.svg", wide: [100, 58], phone: [180, 24] },
        windows: { title: "Windows x64", icon: "windows", wide: [360, 26], phone: [80, 86] },
        linux: { title: "Linux x64", icon: "linux", wide: [360, 90], phone: [280, 86] },
        winDepot: {
          title: "Steam",
          detail: "Windows depot",
          icon: "steam.webp",
          wide: [900, 26],
          phone: [80, 148],
          delivery: true,
        },
        linuxDepot: {
          title: "Steam",
          detail: "Linux depot",
          icon: "steam.webp",
          wide: [900, 90],
          phone: [280, 148],
          delivery: true,
        },
        bundle: {
          title: "Bundle ZIP",
          detail: "Both builds",
          icon: "zip",
          wide: [660, 154],
          phone: [80, 210],
        },
        itch: {
          title: "itch.io",
          icon: "itch-icon.webp",
          wide: [900, 154],
          phone: [280, 210],
          delivery: true,
        },
      },
      stages: [
        [
          {
            from: "source",
            to: "windows",
            wide: "M194 58 H230 V36 Q230 26 240 26 H267",
            phone: "M180 44 V55 H87 Q80 55 80 62 V66",
          },
          {
            from: "source",
            to: "linux",
            wide: "M194 58 H230 V80 Q230 90 240 90 H267",
            phone: "M180 44 V55 H273 Q280 55 280 62 V66",
          },
        ],
        [
          { from: "windows", to: "winDepot", wide: "M453 26 H808", phone: "M80 106 V128" },
          { from: "linux", to: "linuxDepot", wide: "M453 90 H808", phone: "M280 106 V128" },
          {
            from: "windows",
            to: "bundle",
            wide: "M453 26 H530 V82 C543 82 543 98 530 98 V144 Q530 154 540 154 H567",
            phone: "M155 86 H180 V172 Q180 179 173 179 H87 Q80 179 80 186 V190",
          },
          {
            from: "linux",
            to: "bundle",
            wide: "M453 90 H490 V114 Q490 124 500 124 H530 V144 Q530 154 540 154 H567",
            phone: "M205 86 H180 V172 Q180 179 173 179 H87 Q80 179 80 186 V190",
          },
        ],
        [{ from: "bundle", to: "itch", wide: "M753 154 H808", phone: "M155 210 H205" }],
      ],
    },
    summary:
      "Godot exports Windows and Linux in parallel. Each goes to its own Steam depot. Both go into one ZIP for itch.io.",
    nodes: {
      source: {
        title: "Godot",
        detail: "Project",
        icon: "godot.svg",
        wide: [105, 127],
        phone: [180, 26],
      },
      windows: {
        title: "Windows x64",
        detail: "Godot preset",
        icon: "windows",
        wide: [365, 48],
        phone: [80, 110],
      },
      linux: {
        title: "Linux x64",
        detail: "Godot preset",
        icon: "linux",
        wide: [365, 206],
        phone: [280, 110],
      },
      winDepot: {
        title: "Steam",
        detail: "Windows depot",
        icon: "steam.webp",
        wide: [905, 48],
        phone: [80, 202],
      },
      linuxDepot: {
        title: "Steam",
        detail: "Linux depot",
        icon: "steam.webp",
        wide: [905, 206],
        phone: [280, 202],
      },
      build: {
        title: "Bundle ZIP",
        detail: "Both builds",
        icon: "zip",
        wide: [635, 127],
        phone: [80, 288],
      },
      itch: {
        title: "itch.io",
        detail: "Windows + Linux",
        icon: "itch-icon.webp",
        wide: [905, 127],
        phone: [280, 288],
      },
    },
    stages: [
      [
        {
          from: "source",
          to: "windows",
          wide: "M200 127 H235 V48 H275",
          phone: "M180 50 V68 H80 V87",
        },
        {
          from: "source",
          to: "linux",
          wide: "M200 127 H235 V206 H275",
          phone: "M180 50 V68 H280 V87",
        },
      ],
      [
        { from: "windows", to: "winDepot", wide: "M455 48 H816", phone: "M80 133 V179" },
        { from: "linux", to: "linuxDepot", wide: "M455 206 H816", phone: "M280 133 V179" },
        {
          from: "windows",
          to: "build",
          wide: "M455 48 H500 V117 H545",
          phone: "M155 110 H173 V240 H65 V265",
        },
        {
          from: "linux",
          to: "build",
          wide: "M455 206 H500 V137 H545",
          phone: "M205 110 H187 V253 H100 V265",
        },
      ],
      [{ from: "build", to: "itch", wide: "M725 127 H816", phone: "M155 288 H205" }],
    ],
  },
  {
    name: "Web game",
    overview: {
      icon: "/folder.svg",
      junctions: { wide: [[655, 90]], phone: [[180, 145]] },
      nodes: {
        source: { title: "Web app ZIP", icon: "zip", wide: [190, 90], phone: [180, 30] },
        extract: {
          title: "Extract ZIP",
          detail: "Web files",
          icon: "folder",
          wide: [500, 90],
          phone: [180, 105],
        },
        poki: {
          title: "Poki",
          icon: "poki-icon.webp",
          wide: [810, 50],
          phone: [80, 185],
          delivery: true,
        },
        itch: {
          title: "itch.io",
          icon: "itch-icon.webp",
          wide: [810, 130],
          phone: [280, 185],
          delivery: true,
        },
      },
      stages: [
        [{ from: "source", to: "extract", wide: "M282 90 H409", phone: "M180 50 V85" }],
        [
          {
            from: "extract",
            to: "poki",
            wide: "M594 90 H655 V62 Q655 50 667 50 H718",
            phone: "M180 125 V145 H90 Q80 145 80 155 V165",
          },
          {
            from: "extract",
            to: "itch",
            wide: "M594 90 H655 V118 Q655 130 667 130 H718",
            phone: "M180 125 V145 H270 Q280 145 280 155 V165",
          },
        ],
      ],
    },
    summary: "Extract the web app ZIP and upload the existing web files to Poki and itch.io.",
    nodes: {
      source: {
        title: "Web game",
        detail: "Web app ZIP",
        icon: "zip",
        wide: [200, 119],
        phone: [180, 26],
      },
      build: {
        title: "Extract ZIP",
        detail: "Web files",
        icon: "folder",
        wide: [500, 119],
        phone: [180, 119],
      },
      poki: {
        title: "Poki",
        detail: "Web",
        icon: "poki-icon.webp",
        wide: [800, 74],
        phone: [80, 212],
      },
      itch: {
        title: "itch.io",
        detail: "Web",
        icon: "itch-icon.webp",
        wide: [800, 164],
        phone: [280, 212],
      },
    },
    stages: [
      [{ from: "source", to: "build", wide: "M295 119 H410", phone: "M180 50 V96" }],
      [
        {
          from: "build",
          to: "poki",
          wide: "M590 119 H650 V74 H710",
          phone: "M180 142 V164 H80 V189",
        },
        {
          from: "build",
          to: "itch",
          wide: "M590 119 H650 V164 H710",
          phone: "M180 142 V164 H280 V189",
        },
      ],
    ],
  },
];
