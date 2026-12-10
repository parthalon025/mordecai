"""Hand-made layout for render.py: where each spec node sits, which icon it
shows, and how each edge is routed. Content (labels, details, edge text) stays
in the spec; change it there.

Coordinates are pixels on a CANVAS-sized page. A node is placed by its centre
"c"; its height comes from its text unless "h" is given. An edge is keyed
"from>to" and is drawn with straight runs and rounded corners:
  "s": (side, at)  where it leaves the source: side R, L, T or B; "at" is the
                   y (for R/L) or x (for T/B) on that side; None is the middle
  "t": (side, at)  where it enters the target, the same way
  "via": [("x", 900), ("y", 400)]  turns: run to x=900, then to y=400
  "lab": (x, y)    centre of the label; default is the middle of the
                   longest run ("seg": n picks run n, "frac": 0..1 the place on it)
Icons are file names in icons/ without the extension.
"""

CANVAS = (1800, 1300)
TOP = 124            # first y of the diagram area
STRIP = (1150, 1272)  # legend and notes strip
LEGEND_W = 760
CARD_W = 320

USER, BROWSER, PHONE = "user", "browser", "mobile"

VIEWS = {
    "context": {
        "boundaries": {
            "tenant": {"r": (32, 262, 1736, 872)},
            "cmr": {"r": (560, 306, 480, 744)},
            "app": {"r": (586, 352, 428, 680)},
            "m365": {"r": (1420, 404, 348, 604), "label_w": 250},
            "ext": {"r": (400, 128, 720, 118)},
        },
        "nodes": {
            "mgr": {"c": (200, 530), "w": 300, "icon": USER},
            "copilot": {"c": (200, 720), "w": 300, "icon": "assistant"},
            "cadmin": {"c": (200, 900), "w": 300, "icon": USER},
            "crawler": {"c": (200, 1080), "w": 300, "icon": PHONE},
            "spa": {"c": (800, 735), "w": 340, "h": 520, "icon": BROWSER},
            "gestalt": {"c": (1270, 345), "w": 300, "icon": "copilot-studio"},
            "od": {"c": (1594, 530), "w": 316, "icon": "onedrive"},
            "sp": {"c": (1594, 632), "w": 316, "icon": "sharepoint"},
            "outlook": {"c": (1594, 734), "w": 316, "icon": "outlook"},
            "users": {"c": (1594, 836), "w": 316, "icon": "office365-users"},
            "forms": {"c": (1594, 938), "w": 316, "icon": "forms", "badge": "excel"},
            "gh": {"c": (880, 187), "w": 320, "icon": "globe"},
        },
        "edges": {
            "mgr>spa": {"s": ("R", 530), "t": ("L", 530)},
            "spa>od": {"s": ("R", 530), "t": ("L", 530), "lab": (1203, 530)},
            "spa>sp": {"s": ("R", 632), "t": ("L", 632), "lab": (1203, 632)},
            "spa>outlook": {"s": ("R", 734), "t": ("L", 734), "lab": (1203, 734)},
            "spa>users": {"s": ("R", 836), "t": ("L", 836), "lab": (1203, 836)},
            "spa>forms": {"s": ("R", 938), "t": ("L", 938), "lab": (1203, 938)},
            "crawler>forms": {"s": ("R", 1080), "t": ("B", 1594), "lab": (1100, 1080)},
            "cadmin>spa": {"s": ("R", 900), "t": ("L", 900)},
            "gestalt>od": {"s": ("R", 345), "via": [("x", 1720)], "t": ("T", 1720), "lab": (1560, 345)},
            "spa>gestalt": {"s": ("T", 930), "via": [("y", 345)], "t": ("L", 345), "lab": (1025, 345)},
            "mgr>copilot": {"s": ("B", 200), "t": ("T", 200)},
            "spa>gh": {"s": ("T", 880), "t": ("B", 880), "lab": (880, 284)},
        },
    },
    "capabilities": {"head_w": 300, "card_w": 440},
    "technology": {
        "boundaries": {
            "t_ten": {"r": (32, 262, 1736, 872)},
            "t_cmr": {"r": (60, 560, 500, 240), "label_w": 300},
            "t_m365": {"r": (1340, 300, 428, 820)},
            "t_ext": {"r": (40, 128, 720, 118)},
        },
        "nodes": {
            "t_spa": {"c": (310, 690), "w": 360, "icon": BROWSER},
            "t_hub": {"c": (880, 680), "w": 340, "h": 420, "icon": "power-platform"},
            "t_od": {"c": (1556, 410), "w": 380, "icon": "onedrive"},
            "t_sp": {"c": (1556, 534), "w": 380, "icon": "sharepoint"},
            "t_forms": {"c": (1556, 658), "w": 380, "icon": "forms"},
            "t_xl": {"c": (1556, 782), "w": 380, "icon": "excel"},
            "t_out": {"c": (1556, 906), "w": 380, "icon": "outlook"},
            "t_usr": {"c": (1556, 1030), "w": 380, "icon": "office365-users"},
            "t_cs": {"c": (880, 1040), "w": 340, "icon": "copilot-studio"},
            "t_m3c": {"c": (310, 960), "w": 360, "icon": "assistant"},
            "t_gh": {"c": (520, 187), "w": 380, "icon": "globe"},
        },
        "edges": {
            "t_spa>t_hub": {"s": ("R", 690), "t": ("L", 690), "lab": (600, 690)},
            "t_hub>t_od": {"s": ("R", 490), "via": [("x", 1150)], "t": ("L", 410), "lab": (1258, 410)},
            "t_hub>t_sp": {"s": ("R", 534), "t": ("L", 534), "lab": (1200, 534)},
            "t_hub>t_forms": {"s": ("R", 658), "t": ("L", 658), "lab": (1200, 658)},
            "t_hub>t_xl": {"s": ("R", 782), "t": ("L", 782), "lab": (1200, 782)},
            "t_hub>t_out": {"s": ("R", 850), "via": [("x", 1200)], "t": ("L", 906), "lab": (1283, 906)},
            "t_hub>t_usr": {"s": ("R", 875), "via": [("x", 1150)], "t": ("L", 1030), "lab": (1258, 1030)},
            "t_hub>t_cs": {"s": ("B", 880), "t": ("T", 880)},
            "t_spa>t_gh": {"s": ("T", 470), "t": ("B", 470), "lab": (470, 400)},
        },
    },
    "identity": {
        "boundaries": {
            "i_ten": {"r": (32, 128, 1736, 1006)},
            "i_admin": {"r": (60, 740, 860, 190)},
            "i_untr": {"r": (1060, 150, 680, 140)},
            "i_od": {"r": (1060, 360, 680, 470)},
            "i_never": {"r": (1100, 550, 600, 250)},
            "i_co": {"r": (1060, 900, 680, 220), "label_w": 400},
        },
        "nodes": {
            "i_mgr": {"c": (220, 290), "w": 300, "icon": USER},
            "i_entra": {"c": (220, 560), "w": 300, "icon": "entra-id"},
            "i_app": {"c": (700, 290), "w": 320, "icon": BROWSER},
            "i_conn": {"c": (700, 560), "w": 320, "icon": "api-connections"},
            "i_dlp": {"c": (700, 845), "w": 320, "icon": "lock-shield"},
            "i_csp": {"c": (240, 845), "w": 300, "icon": "lock-shield"},
            "i_shared": {"c": (1400, 462), "w": 380, "icon": "onedrive"},
            "i_priv": {"c": (1450, 690), "w": 340, "icon": "onedrive"},
            "i_cf": {"c": (1400, 1012), "w": 380, "icon": "sharepoint"},
            "i_cadm": {"c": (700, 1060), "w": 320, "icon": USER},
            "i_gest": {"c": (1400, 240), "w": 380, "icon": "copilot-studio"},
        },
        "edges": {
            "i_mgr>i_entra": {"s": ("B", 220), "t": ("T", 220)},
            "i_mgr>i_app": {"s": ("R", 290), "t": ("L", 290)},
            "i_app>i_conn": {"s": ("B", 700), "t": ("T", 700)},
            "i_conn>i_shared": {"s": ("R", 530), "via": [("x", 980)], "t": ("L", 462), "lab": (1135, 462)},
            "i_conn>i_priv": {"s": ("R", 565), "via": [("x", 1000)], "t": ("L", 690), "lab": (1190, 690)},
            "i_conn>i_cf": {"s": ("R", 595), "via": [("x", 960)], "t": ("L", 987), "lab": (1135, 987)},
            "i_dlp>i_conn": {"s": ("T", 700), "t": ("B", 700), "lab": (700, 680)},
            "i_gest>i_shared": {"s": ("B", 1400), "t": ("T", 1400), "lab": (1400, 325)},
            "i_cadm>i_cf": {"s": ("R", 1037), "t": ("L", 1037), "lab": (1035, 1037)},
        },
    },
    "dataflow": {
        "boundaries": {
            "d_od": {"r": (960, 150, 808, 680)},
            "d_sp": {"r": (440, 880, 600, 236)},
        },
        "nodes": {
            "d_rep": {"c": (180, 270), "w": 280, "icon": "file"},
            "d_dir": {"c": (180, 400), "w": 280, "icon": "entra-id"},
            "d_form": {"c": (180, 530), "w": 280, "icon": "forms"},
            "d_cal": {"c": (180, 660), "w": 280, "icon": "outlook"},
            "d_cop": {"c": (180, 1000), "w": 280, "icon": "assistant"},
            "d_app": {"c": (670, 465), "w": 340, "h": 470, "icon": BROWSER},
            "d_roster": {"c": (1185, 270), "w": 330, "icon": "file"},
            "d_notes": {"c": (1185, 400), "w": 330, "icon": "file"},
            "d_sess": {"c": (1185, 530), "w": 330, "icon": "file"},
            "d_tot": {"c": (1185, 660), "w": 330, "icon": "file"},
            "d_loot": {"c": (1580, 270), "w": 300, "icon": "file"},
            "d_gest": {"c": (1580, 1000), "w": 300, "icon": "copilot-studio"},
            "d_cf": {"c": (590, 1010), "w": 260, "icon": "sharepoint"},
            "d_best": {"c": (880, 1010), "w": 260, "icon": "sharepoint"},
        },
        "edges": {
            "d_rep>d_app": {"s": ("R", 270), "t": ("L", 270), "lab": (410, 270)},
            "d_dir>d_app": {"s": ("R", 400), "t": ("L", 400), "lab": (410, 400)},
            "d_form>d_app": {"s": ("R", 530), "t": ("L", 530), "lab": (410, 530)},
            "d_cal>d_app": {"s": ("R", 660), "t": ("L", 660), "lab": (410, 660)},
            "d_app>d_roster": {"s": ("R", 270), "t": ("L", 270), "lab": (930, 270)},
            "d_app>d_notes": {"s": ("R", 400), "t": ("L", 400), "lab": (930, 400)},
            "d_app>d_sess": {"s": ("R", 530), "t": ("L", 530), "lab": (930, 530)},
            "d_app>d_tot": {"s": ("R", 660), "t": ("L", 660), "lab": (930, 660)},
            "d_cf>d_app": {"s": ("T", 680), "t": ("B", 680), "lab": (680, 760)},
            "d_app>d_best": {"s": ("B", 800), "t": ("T", 800), "lab": (800, 830)},
            "d_app>d_cop": {"s": ("L", 680), "via": [("x", 410)], "t": ("R", 1000), "lab": (410, 840)},
            "d_tot>d_gest": {"s": ("R", 660), "via": [("x", 1500)], "t": ("T", 1500), "lab": (1425, 660)},
            "d_gest>d_loot": {"s": ("T", 1660), "t": ("B", 1660), "lab": (1660, 620)},
        },
    },
    "seq_start": {
        "participants": {
            "m": {"icon": USER, "kind": "actor"},
            "rt": {"kind": "external"},
            "en": {"icon": "entra-id", "kind": "security"},
            "a": {"icon": BROWSER, "kind": "service"},
            "od": {"icon": "onedrive", "kind": "data"},
            "sp": {"icon": "sharepoint", "kind": "data"},
            "us": {"icon": "office365-users", "kind": "external"},
        },
        "frames": [
            {"kind": "alt", "steps": (8, 9), "guard": "[company file can't be read, or is bad]",
             "dividers": [(9, "[company file read and good]")], "pad_l": 120, "pad_r": 330},
        ],
    },
    "seq_vote": {
        "participants": {
            "m": {"icon": USER, "kind": "actor"},
            "a": {"icon": BROWSER, "kind": "service"},
            "c": {"icon": PHONE, "kind": "actor"},
            "f": {"icon": "forms", "kind": "data"},
            "od": {"icon": "onedrive", "kind": "data"},
            "sp": {"icon": "sharepoint", "kind": "data"},
            "g": {"icon": "copilot-studio", "kind": "external"},
        },
        "frames": [
            {"kind": "loop", "steps": (3, 6), "guard": "[while the vote window is open]", "pad_l": 130, "pad_r": 300},
        ],
    },
    "ops": {
        "boundaries": {
            "o_gh": {"r": (310, 150, 1458, 380)},
            "o_org": {"r": (32, 600, 1736, 534)},
            "o_env": {"r": (900, 660, 520, 450), "label_w": 300},
        },
        "nodes": {
            "o_dev": {"c": (145, 300), "w": 220, "icon": USER},
            "o_repo": {"c": (610, 300), "w": 300, "icon": "code"},
            "o_ci": {"c": (1035, 300), "w": 300, "icon": "builds"},
            "o_rel": {"c": (1470, 280), "w": 320, "icon": "workflow"},
            "o_pkg": {"c": (1470, 450), "w": 320, "icon": "download"},
            "o_inst": {"c": (180, 780), "w": 280, "icon": USER},
            "o_cli": {"c": (600, 780), "w": 320, "icon": "dev-console"},
            "o_app": {"c": (1160, 780), "w": 340, "icon": BROWSER},
            "o_tel": {"c": (1160, 990), "w": 340, "icon": "log-streaming"},
            "o_mgr": {"c": (1610, 780), "w": 280, "icon": USER},
        },
        "edges": {
            "o_dev>o_repo": {"s": ("R", 300), "t": ("L", 300)},
            "o_repo>o_ci": {"s": ("R", 300), "t": ("L", 300)},
            "o_ci>o_rel": {"s": ("R", 300), "t": ("L", 300)},
            "o_rel>o_pkg": {"s": ("B", 1470), "t": ("T", 1470)},
            "o_inst>o_cli": {"s": ("R", 780), "t": ("L", 780)},
            "o_cli>o_pkg": {"s": ("T", 600), "via": [("y", 450)], "t": ("L", 450), "lab": (955, 450)},
            "o_cli>o_app": {"s": ("R", 780), "t": ("L", 780)},
            "o_app>o_tel": {"s": ("B", 1160), "t": ("T", 1160)},
            "o_mgr>o_app": {"s": ("L", 780), "t": ("R", 780)},
            "o_app>o_pkg": {"s": ("T", 1320), "t": ("B", 1320), "lab": (1320, 565)},
        },
    },
}
