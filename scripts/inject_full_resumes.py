"""
Inject Alice/Thabo and Bob/Lerato example profiles into Expo AsyncStorage (RKStorage).

Writes canonical Core profile documents only:
  ns_jr_data_userProfile_<profileId>

Legacy keys (neltz_jobready_resume_data_*, meta, ui_settings) are NOT written.
The app migrates/purges any old keys on startup (see Core purgeLegacyProfileStorage).
"""

import copy
import json
import os
import sqlite3
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

ROOT = os.path.dirname(os.path.abspath(__file__))
THABO = json.load(open(os.path.join(ROOT, "fixtures", "thabo_full_resume.json"), encoding="utf-8"))
LERATO = json.load(open(os.path.join(ROOT, "fixtures", "lerato_sales_resume.json"), encoding="utf-8"))
DB = os.path.join(os.environ["TEMP"], "RKStorage.bin")

PROFILE_DOC_PREFIX = "ns_jr_data_userProfile_"
QA_BOOTSTRAP_KEY = "neltz_jobready_qa_resume_fixtures_v1"

TARGETED_VISIBILITY = {
    "pd_contact_phone": False,
    "exp_job_2": False,
    "section_hobbies": False,
    "skills_Soft": False,
    "skills_soft": False,
}

MAIN_UI = {
    "TechFormat": "list",
    "SoftFormat": "list",
    "NameCase": "title",
    "Layout": "professional",
    "isMain": True,
    "visibility_flags": {},
    "ContactSeparator": "dot",
}

TARGETED_UI = {
    "TechFormat": "comma",
    "SoftFormat": "comma",
    "NameCase": "upper",
    "Layout": "professional",
    "isMain": False,
    "visibility_flags": TARGETED_VISIBILITY,
    "visibility": TARGETED_VISIBILITY,
    "ContactSeparator": "pipe",
}

# Session / ephemeral keys — not persisted in resume_PrintFormatting (Core strips on load).
EPHEMERAL_PRINT_KEYS = {
    "Layout",
    "layoutManifestId",
    "previewThemeToken",
    "previewExportFormat",
    "previewMatchExport",
    "layoutStripIds",
    "previewFitMode",
    "previewFullScreen",
    "previewEnableScroll",
    "previewShowMarkup",
    "previewFooterLabelMode",
    "previewFooterTwoLines",
    "isMain",
    "visibility",
    "visibility_flags",
    "lastModified",
}

DEFAULT_POPIA = {
    "identity_Number": True,
    "street_Number": True,
    "street_Name": True,
}

ALICE = "prof_demo_1"
BOB = "prof_demo_2"
MASTER_ID = "res_1790539140287"
LERATO_ID = "res_1786099657696"
NOW_MS = int(time.time() * 1000)
NOW_ISO = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def strip_persisted_format(ui: dict) -> dict:
    return {k: v for k, v in ui.items() if k not in EPHEMERAL_PRINT_KEYS}


def career_from_fixture(raw: dict, career_id: str) -> dict:
    data = copy.deepcopy(raw)
    data.pop("visibility", None)
    data["id"] = career_id
    return data


def build_profile_document(
    career_data: Dict[str, Any],
    main_name: str,
    main_formatting: Dict[str, Any],
    main_visibility: Optional[Dict[str, Any]] = None,
    targets: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    targets = targets or []
    resume_targets = []
    for t in targets:
        resume_targets.append(
            {
                "resume_id": t["resume_id"],
                "resume_data": {
                    "resume_Name": t["resume_name"],
                    "resume_PopiaFieldMasks": dict(DEFAULT_POPIA),
                    "resume_PrintVisibility": dict(t.get("print_visibility") or {}),
                    "resume_PrintFormatting": strip_persisted_format(t.get("print_formatting") or {}),
                },
            }
        )

    return {
        "career_data": career_data,
        "resumes": {
            "resume_main": {
                "resume_Name": main_name,
                "resume_PopiaFieldMasks": dict(DEFAULT_POPIA),
                "resume_PrintVisibility": dict(main_visibility or {}),
                "resume_PrintFormatting": strip_persisted_format(main_formatting),
            },
            "resume_targets": resume_targets,
        },
        "updatedAt": NOW_ISO,
        "updatedAtMs": NOW_MS,
    }


con = sqlite3.connect(DB)
cur = con.cursor()
cur.execute(
    "CREATE TABLE IF NOT EXISTS catalystLocalStorage "
    "(key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)"
)


def put(key, value):
    raw = json.dumps(value, ensure_ascii=False)
    cur.execute(
        "INSERT INTO catalystLocalStorage(key,value) VALUES(?,?) "
        "ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        (key, raw),
    )


thabo_career = career_from_fixture(THABO, MASTER_ID)
lerato_career = career_from_fixture(LERATO, LERATO_ID)

alice_doc = build_profile_document(
    thabo_career,
    "Thabo Master CV",
    MAIN_UI,
    TARGETED_VISIBILITY,
    [
        {
            "resume_id": "targeted_sales",
            "resume_name": "Targeted Sales CV",
            "print_visibility": TARGETED_VISIBILITY,
            "print_formatting": TARGETED_UI,
        }
    ],
)

bob_doc = build_profile_document(
    lerato_career,
    "Lerato Sales CV",
    MAIN_UI,
)

put(f"{PROFILE_DOC_PREFIX}{ALICE}", alice_doc)
put(f"{PROFILE_DOC_PREFIX}{BOB}", bob_doc)

profiles = [
    {
        "id": ALICE,
        "name": "Alice",
        "email": "",
        "isGuest": False,
        "isLocal": True,
        "isOnline": False,
        "socialLinks": {},
        "lastLogin": NOW_MS,
    },
    {
        "id": BOB,
        "name": "Bob",
        "email": "",
        "isGuest": False,
        "isLocal": True,
        "isOnline": False,
        "socialLinks": {},
        "lastLogin": NOW_MS,
    },
]
put("neltz_jobready_profiles", profiles)
put("neltz_jobready_last_active_id", ALICE)
put(QA_BOOTSTRAP_KEY, True)

con.commit()
con.close()
print(f"Injected canonical profile docs for Alice ({ALICE}) and Bob ({BOB}) into {DB}")