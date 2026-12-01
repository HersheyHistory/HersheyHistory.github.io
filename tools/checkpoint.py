"""
Checkpoints: frozen, named copies of the game's site list.

public/landmarks.json is the DRAFT. Editing it changes nothing players see.
The site editor (/editor/ on Netlify, see EDITOR-SETUP.md) does all of this
without the command line; this tool is for doing it by hand.
Players see the newest checkpoint; earlier ones stay playable from the
/checkpoints/ page. Preview the draft at  <site>/?checkpoint=draft

    python tools/checkpoint.py create "Holiday tour 2026" --note "Adds the Round Barn" --by "Art"
    python tools/checkpoint.py list
    python tools/checkpoint.py check

A checkpoint is public/content/checkpoints/<id>.json (a copy of landmarks.json)
plus an entry at the top of public/content/checkpoints.json. Photos are shared
by every checkpoint, so a photo file must never be renamed, replaced or
deleted while any checkpoint still uses it. `check` enforces that, and the
Pages workflow runs it before every build.
"""
import argparse
import datetime as dt
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
DRAFT = PUBLIC / "landmarks.json"
CONTENT = PUBLIC / "content"
INDEX = CONTENT / "checkpoints.json"
CHECKPOINT_DIR = CONTENT / "checkpoints"

ID_PATTERN = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
IMAGE_FIELDS = ("thenImage", "nowImage")


def load_index():
    if not INDEX.exists():
        return []
    data = json.loads(INDEX.read_text(encoding="utf-8"))
    return data.get("checkpoints", [])


def save_index(checkpoints):
    CONTENT.mkdir(parents=True, exist_ok=True)
    text = json.dumps({"checkpoints": checkpoints}, indent=2, ensure_ascii=False)
    INDEX.write_text(text + "\n", encoding="utf-8")


def slugify(text):
    slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    return slug[:50].strip("-") or "checkpoint"


def problems_with_sites(sites, label):
    """Everything that would break the game, in plain words. Empty if fine."""
    if not isinstance(sites, list) or not sites:
        return [f"{label}: has no sites."]
    problems = []
    seen_ids = set()
    for n, site in enumerate(sites, start=1):
        name = site.get("title") or f"site {n}"
        where = f"{label}, {name}"
        if site.get("id") in seen_ids:
            problems.append(f"{where}: id {site.get('id')} is used twice.")
        seen_ids.add(site.get("id"))
        if not site.get("title"):
            problems.append(f"{where}: has no TITLE.")
        if not site.get("thenImage"):
            problems.append(f"{where}: has no THEN PHOTO.")
        for field in ("lat", "lng"):
            if not isinstance(site.get(field), (int, float)):
                problems.append(f"{where}: has no {'LATITUDE' if field == 'lat' else 'LONGITUDE'}.")
        for field in IMAGE_FIELDS:
            path = site.get(field)
            if not path or re.match(r"^https?://", path, re.I):
                continue
            if not (PUBLIC / path.lstrip("./")).is_file():
                problems.append(f"{where}: photo {path} is not in public/{Path(path).parent}/.")
    return problems


def cmd_create(args):
    draft = json.loads(DRAFT.read_text(encoding="utf-8"))
    # Unfinished sites stay out of the checkpoint, as they do in the site editor.
    sites, held_back = [], []
    for site in draft:
        problems = problems_with_sites([site], "landmarks.json")
        (held_back if problems else sites).append((site, problems) if problems else site)
    for _site, problems in held_back:
        print("Left out, not finished:\n  " + "\n  ".join(problems))
    if not sites:
        print("Not creating a checkpoint: no site in landmarks.json is finished.")
        return 1

    checkpoints = load_index()
    today = dt.date.today().isoformat()
    base_id = f"{today}-{slugify(args.name)}"
    taken = {c["id"] for c in checkpoints}
    cp_id, n = base_id, 2
    while cp_id in taken:
        cp_id, n = f"{base_id}-{n}", n + 1

    if checkpoints:
        newest = json.loads((CHECKPOINT_DIR / f"{checkpoints[0]['id']}.json").read_text(encoding="utf-8"))
        if newest == sites and not args.force:
            print(f"landmarks.json is identical to the newest checkpoint, \"{checkpoints[0]['name']}\".")
            print("Nothing to publish. Use --force to make a checkpoint anyway.")
            return 1

    CHECKPOINT_DIR.mkdir(parents=True, exist_ok=True)
    if held_back:
        text = json.dumps(sites, indent=2, ensure_ascii=False) + "\n"
        (CHECKPOINT_DIR / f"{cp_id}.json").write_text(text, encoding="utf-8")
    else:
        shutil.copyfile(DRAFT, CHECKPOINT_DIR / f"{cp_id}.json")
    entry = {
        "id": cp_id,
        "name": args.name.strip(),
        "publishedAt": today,
        "siteCount": len(sites),
    }
    if args.note:
        entry["note"] = args.note.strip()
    if args.by:
        entry["publishedBy"] = args.by.strip()
    save_index([entry] + checkpoints)
    print(f"Created checkpoint {cp_id} ({len(sites)} sites).")
    print("Commit and push it to make it the game everyone plays.")
    return 0


def cmd_list(_args):
    checkpoints = load_index()
    if not checkpoints:
        print("No checkpoints yet. Players see public/landmarks.json directly.")
        return 0
    for i, c in enumerate(checkpoints):
        flag = "  <- players see this one" if i == 0 else ""
        print(f"{c['publishedAt']}  {c['name']}  ({c['siteCount']} sites)  [{c['id']}]{flag}")
    return 0


def cmd_check(_args):
    problems = []
    checkpoints = load_index()
    ids = [c.get("id") for c in checkpoints]
    for cp_id in ids:
        if not isinstance(cp_id, str) or not ID_PATTERN.match(cp_id):
            problems.append(f"checkpoints.json: {cp_id!r} is not a valid checkpoint id.")
    if len(set(ids)) != len(ids):
        problems.append("checkpoints.json: the same checkpoint id is listed twice.")

    for c in checkpoints:
        path = CHECKPOINT_DIR / f"{c.get('id')}.json"
        if not path.is_file():
            problems.append(f"checkpoint {c.get('id')}: file {path.relative_to(ROOT)} is missing.")
            continue
        sites = json.loads(path.read_text(encoding="utf-8"))
        problems += problems_with_sites(sites, f"checkpoint \"{c.get('name')}\"")
        if c.get("siteCount") != len(sites):
            problems.append(f"checkpoint {c['id']}: siteCount says {c.get('siteCount')}, file has {len(sites)}.")

    listed = {f"{i}.json" for i in ids}
    if CHECKPOINT_DIR.is_dir():
        for f in sorted(CHECKPOINT_DIR.glob("*.json")):
            if f.name not in listed:
                problems.append(f"{f.relative_to(ROOT)} is not listed in checkpoints.json.")

    # The draft may be unfinished, so its problems are reported but don't fail.
    draft_notes = problems_with_sites(json.loads(DRAFT.read_text(encoding="utf-8")), "draft")

    if problems:
        print("Checkpoint problems:\n  " + "\n  ".join(problems))
    if draft_notes:
        print("Draft (landmarks.json) notes, not blocking:\n  " + "\n  ".join(draft_notes))
    if not problems:
        print(f"All {len(checkpoints)} checkpoint(s) OK.")
    return 1 if problems else 0


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)

    create = sub.add_parser("create", help="Freeze landmarks.json as a new checkpoint")
    create.add_argument("name", help='Name players see, e.g. "Holiday tour 2026"')
    create.add_argument("--note", help="One line about what changed")
    create.add_argument("--by", help="Who published it")
    create.add_argument("--force", action="store_true", help="Create even if nothing changed")
    create.set_defaults(func=cmd_create)

    sub.add_parser("list", help="List checkpoints, newest first").set_defaults(func=cmd_list)
    sub.add_parser("check", help="Verify every checkpoint and its photos").set_defaults(func=cmd_check)

    args = parser.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
