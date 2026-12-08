#!/usr/bin/env python3
"""Build a local, allowlisted Season 1 Alpha player candidate outside the checkout."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import posixpath
import re
import subprocess
import sys
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parents[1]
ALLOWLIST = Path(__file__).with_name("alpha_player_candidate_allowlist.tsv")
EXPECTED_FILES = 145

# The staged launcher reuses the original HTML and has one route-only change in
# the staged runtime. The checked-in launcher and source are never edited.
TRANSFORMS = {
    "season-alpha/main.mjs": (
        "season-alpha/main.mjs",
        b"url:'./e04-preview.html'",
        b"url:'./e04-paper-player.html'",
    ),
}

SCENE_ENTRIES = (
    (1, "/", "index.html"),
    (2, "/e02/", "e02/index.html"),
    (3, "/e03/", "e03/index.html"),
    (4, "/season-alpha/e04-paper-player.html", "season-alpha/e04-paper-player.html"),
    (5, "/e05-scene/", "e05-scene/index.html"),
    (6, "/e06-scene/", "e06-scene/index.html"),
    (7, "/e06-scene/", "e06-scene/index.html"),
    (8, "/e07-scene/", "e07-scene/index.html"),
    (9, "/e08-scene/", "e08-scene/index.html"),
    (10, "/e09-scene/", "e09-scene/index.html"),
    (11, "/e10-scene/", "e10-scene/index.html"),
    (12, "/e11-scene/", "e11-scene/index.html"),
)

FORBIDDEN_PARTS = {
    ".git",
    ".github",
    ".aws",
    ".ssh",
    "tests",
    "test-results",
    "node_modules",
    "artifacts",
    "secrets",
    "private",
    "dist",
    "build",
    "coverage",
    "target",
    "output",
}
FORBIDDEN_EXACT = {
    "e04/authoring-ui.html",
    "e04/authoring-ui.mjs",
    "e04/authoring-ui.css",
    "season-alpha/e04-preview.html",
    "season-alpha/e04-preview.mjs",
}
FORBIDDEN_SUFFIXES = {".pem", ".key", ".p12", ".pfx"}

MODULE_IMPORT_RE = re.compile(
    r"""(?:\bfrom\s*|\bimport\s*(?:\(\s*)?)["']([^"']+)["']"""
)
HTML_TAG_RE = re.compile(
    r"""<(script|link|img|audio|source|video)\b([^>]*)>""",
    re.IGNORECASE | re.DOTALL,
)
HTML_ATTR_RE = re.compile(r"""\b(src|href)\s*=\s*(["'])(.*?)\2""", re.IGNORECASE)
CSS_URL_RE = re.compile(r"""url\(\s*(["']?)(.*?)\1\s*\)""", re.IGNORECASE)
SCENE_SLOT_RE = re.compile(rb"\{slot:(\d+),episode:")
SCENE_ROUTE_RE = re.compile(rb"\{slot:(\d+),episode:'[^']+'[^}]*?url:'([^']+)'")


def git_bytes(*args: str) -> bytes:
    result = subprocess.run(
        ["git", "-C", str(ROOT), *args],
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    return result.stdout


def git_text(*args: str) -> str:
    return git_bytes(*args).decode("utf-8").strip()


def load_allowlist() -> list[tuple[str, str]]:
    with ALLOWLIST.open("r", encoding="utf-8", newline="") as stream:
        rows = list(csv.reader(stream, delimiter="\t"))
    if not rows or rows[0] != ["source_path", "stage_path"]:
        raise SystemExit(f"Unexpected allowlist header: {ALLOWLIST}")

    entries = []
    for line_number, row in enumerate(rows[1:], start=2):
        if len(row) != 2:
            raise SystemExit(f"{ALLOWLIST}:{line_number}: expected two tab-separated paths")
        source, staged = row
        validate_relative_path(source, f"{ALLOWLIST}:{line_number} source")
        validate_relative_path(staged, f"{ALLOWLIST}:{line_number} stage")
        validate_stage_path(staged)
        entries.append((source, staged))

    staged_paths = [staged for _, staged in entries]
    source_paths = [source for source, _ in entries]
    if len(entries) != EXPECTED_FILES:
        raise SystemExit(f"Allowlist must contain {EXPECTED_FILES} files, found {len(entries)}")
    if len(staged_paths) != len(set(staged_paths)):
        raise SystemExit("Allowlist contains duplicate staged paths")
    if len(source_paths) != len(set(source_paths)):
        raise SystemExit("Allowlist contains duplicate source paths")
    if staged_paths != sorted(staged_paths):
        raise SystemExit("Allowlist entries must be sorted by staged path")
    for staged, (source, _, _) in TRANSFORMS.items():
        if (source, staged) not in entries:
            raise SystemExit(f"Missing required launcher mapping: {source} -> {staged}")
    transform_sources = {source: staged for staged, (source, _, _) in TRANSFORMS.items()}
    for source, staged in entries:
        validate_source_path(source, staged, transform_sources)
    return entries


def validate_relative_path(value: str, label: str) -> None:
    path = PurePosixPath(value)
    if (
        not value
        or value.startswith("/")
        or "\\" in value
        or any(part in {"", ".", ".."} for part in value.split("/"))
        or path.is_absolute()
    ):
        raise SystemExit(f"{label}: expected a safe repository-relative POSIX path: {value!r}")


def validate_stage_path(value: str) -> None:
    path = PurePosixPath(value)
    if any(part in FORBIDDEN_PARTS for part in path.parts):
        raise SystemExit(f"Forbidden staging path: {value}")
    if value in FORBIDDEN_EXACT:
        raise SystemExit(f"Forbidden authoring/default-launcher path: {value}")
    if path.name.lower().startswith((".env", ".netrc", ".npmrc")):
        raise SystemExit(f"Secret/config file is not stageable: {value}")
    if path.suffix.lower() in FORBIDDEN_SUFFIXES:
        raise SystemExit(f"Private-key material is not stageable: {value}")
    if value.startswith("authoring-labs/") and path.suffix.lower() != ".mjs":
        raise SystemExit(f"Only explicitly listed pure .mjs runtime dependencies may be staged from authoring-labs: {value}")


def validate_source_path(value: str, staged: str, transform_sources: dict[str, str]) -> None:
    path = PurePosixPath(value)
    if any(part in FORBIDDEN_PARTS for part in path.parts):
        raise SystemExit(f"Forbidden source path: {value}")
    if path.name.lower().startswith((".env", ".netrc", ".npmrc")):
        raise SystemExit(f"Secret/config file is not stageable: {value}")
    if path.suffix.lower() in FORBIDDEN_SUFFIXES:
        raise SystemExit(f"Private-key material is not stageable: {value}")
    if value in FORBIDDEN_EXACT and transform_sources.get(value) != staged:
        raise SystemExit(f"Forbidden authoring/default-launcher source: {value}")
    if value.startswith("authoring-labs/") and path.suffix.lower() != ".mjs":
        raise SystemExit(f"Only explicitly listed pure .mjs runtime dependencies may be staged from authoring-labs: {value}")


def require_clean_checkout() -> tuple[str, str]:
    changes = git_text("status", "--porcelain=v1", "--untracked-files=all")
    if changes:
        raise SystemExit("Checkout must be clean before staging:\n" + changes)
    head = git_text("rev-parse", "HEAD")
    tree = git_text("rev-parse", "HEAD^{tree}")
    return head, tree


def resolve_source_commit(source_ref: str) -> tuple[str, str]:
    if not source_ref or source_ref.startswith("-"):
        raise SystemExit("Invalid --source-ref")
    try:
        commit = git_text("rev-parse", "--verify", f"{source_ref}^{{commit}}")
    except subprocess.CalledProcessError as error:
        raise SystemExit(f"Source ref is not a local commit: {source_ref}") from error
    tree = git_text("rev-parse", "--verify", f"{commit}^{{tree}}")
    return commit, tree


def read_git_file(commit: str, source: str) -> bytes:
    entry = git_bytes("ls-tree", "-z", "--full-tree", commit, "--", source)
    record = entry.rstrip(b"\0")
    if not record or b"\t" not in record:
        raise SystemExit(f"Source path is missing at {commit}: {source}")
    metadata, _ = record.split(b"\t", 1)
    mode, kind, _object_id = metadata.split()
    if kind != b"blob" or mode not in {b"100644", b"100755"}:
        raise SystemExit(f"Source must be a regular tracked file: {source}")
    return git_bytes("show", f"{commit}:{source}")


def apply_launcher_transform(staged: str, source: str, contents: bytes) -> bytes:
    rule = TRANSFORMS.get(staged)
    if not rule:
        return contents
    expected_source, old, new = rule
    if source != expected_source or contents.count(old) != 1:
        raise SystemExit(f"Expected exactly one bounded launcher transform in {source}")
    return contents.replace(old, new, 1)


def local_dependency(owner: str, reference: str) -> str | None:
    reference = reference.strip()
    if not reference or reference.startswith(("#", "data:", "blob:", "javascript:")):
        return None
    parsed = urlsplit(reference)
    if parsed.scheme or parsed.netloc:
        return None
    path = parsed.path
    if not path:
        return None
    if path.startswith("/"):
        return posixpath.normpath(path.lstrip("/"))
    return posixpath.normpath(posixpath.join(posixpath.dirname(owner), path))


def validate_runtime_closure(staged_files: dict[str, bytes]) -> None:
    missing = []

    def add_if_missing(owner: str, reference: str) -> None:
        target = local_dependency(owner, reference)
        if target and target not in staged_files:
            missing.append(f"{owner} -> {reference} ({target})")

    for owner, contents in staged_files.items():
        suffix = PurePosixPath(owner).suffix.lower()
        if suffix in {".mjs", ".js"}:
            source = contents.decode("utf-8")
            for dependency in MODULE_IMPORT_RE.findall(source):
                if dependency.startswith(("./", "../")):
                    add_if_missing(owner, dependency)
        elif suffix == ".html":
            source = contents.decode("utf-8")
            for tag, attributes in HTML_TAG_RE.findall(source):
                for attribute, _quote, value in HTML_ATTR_RE.findall(attributes):
                    expected_attribute = "href" if tag.lower() == "link" else "src"
                    if attribute.lower() == expected_attribute:
                        add_if_missing(owner, value)
        elif suffix == ".css":
            source = contents.decode("utf-8")
            for dependency in CSS_URL_RE.findall(source):
                add_if_missing(owner, dependency[1])

    if missing:
        raise SystemExit("Runtime dependency is outside the allowlist:\n  " + "\n  ".join(sorted(missing)))


def validate_scene_entries(staged_files: dict[str, bytes]) -> None:
    if len(SCENE_ENTRIES) != 12 or [slot for slot, _, _ in SCENE_ENTRIES] != list(range(1, 13)):
        raise SystemExit("The staged launcher must describe 12 ordered scene slots")

    launcher = staged_files["season-alpha/main.mjs"]
    slots = [int(value) for value in SCENE_SLOT_RE.findall(launcher)]
    if slots != list(range(1, 13)):
        raise SystemExit(f"Expected launcher slots 1–12; found {slots}")
    routes = [(int(slot), url.decode("utf-8")) for slot, url in SCENE_ROUTE_RE.findall(launcher)]
    if len(routes) != len(SCENE_ENTRIES):
        raise SystemExit(f"Expected 12 scene routes; found {len(routes)}")
    for (slot, expected_route, expected_file), (actual_slot, url) in zip(SCENE_ENTRIES, routes):
        target = local_dependency("season-alpha/main.mjs", url)
        is_directory = urlsplit(url).path.endswith("/")
        actual_file = posixpath.normpath(posixpath.join(target, "index.html")) if is_directory else target
        actual_route = (
            f"/{target.rstrip('/')}/" if is_directory and target != "." else "/"
            if is_directory
            else f"/{target}"
        )
        if actual_slot != slot or actual_route != expected_route or actual_file != expected_file:
            raise SystemExit(
                f"Scene route mismatch for slot {slot}: {url} -> {actual_route} / {actual_file}"
            )

    missing = []
    for slot, _route, file_name in SCENE_ENTRIES:
        html = staged_files.get(file_name)
        if html is None:
            missing.append(f"slot {slot}: {file_name}")
            continue
        prefix = html[:2048].lower()
        if b"<!doctype html" not in prefix or b"<title>" not in prefix:
            raise SystemExit(f"Scene slot {slot} is not a standalone HTML entry: {file_name}")
    if missing:
        raise SystemExit("Missing HTML scene entries:\n  " + "\n  ".join(missing))

    if b"url:'./e04-paper-player.html'" not in launcher:
        raise SystemExit("Opt-in slot 4 does not target the E04 PAPER player")
    if b"url:'./e04-preview.html'" in launcher:
        raise SystemExit("Default E04 authoring preview must not be in the player launcher")


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def prepare_output_path(argument: Path) -> Path:
    candidate = argument.expanduser()
    if not candidate.is_absolute():
        candidate = Path.cwd() / candidate
    candidate = Path(os.path.abspath(candidate))
    if os.path.lexists(candidate):
        raise SystemExit(f"Refusing to overwrite existing output: {candidate}")
    if not candidate.parent.is_dir():
        raise SystemExit(f"Output parent must already exist: {candidate.parent}")
    output = candidate.resolve(strict=False)
    try:
        output.relative_to(ROOT)
    except ValueError:
        return output
    raise SystemExit("Output must be outside the repository checkout")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True, help="new output directory outside the checkout")
    parser.add_argument("--source-ref", default="HEAD", help="local Git commit/ref to package; default: HEAD")
    args = parser.parse_args()

    builder_head, _builder_tree = require_clean_checkout()
    source_head, source_tree = resolve_source_commit(args.source_ref)
    output = prepare_output_path(args.output)
    entries = load_allowlist()

    staged_files: dict[str, bytes] = {}
    for source, staged in entries:
        contents = read_git_file(source_head, source)
        staged_files[staged] = apply_launcher_transform(staged, source, contents)

    validate_runtime_closure(staged_files)
    validate_scene_entries(staged_files)

    manifest_lines = [
        f"{sha256(staged_files[path])}  {path}\n"
        for path in sorted(staged_files)
    ]
    manifest_bytes = "".join(manifest_lines).encode("utf-8")
    manifest_digest = sha256(manifest_bytes)
    allowlist_digest = sha256(ALLOWLIST.read_bytes())
    provenance = {
        "kind": "local opt-in player staging; not release/deployment package",
        "source_head": source_head,
        "source_tree": source_tree,
        "builder_head": builder_head,
        "allowlist": "scripts/alpha_player_candidate_allowlist.tsv",
        "allowlist_sha256": allowlist_digest,
        "manifest_sha256": manifest_digest,
        "files": len(staged_files),
        "slot_html_checks": len(SCENE_ENTRIES),
        "launcher_variant": {
            "html": "season-alpha/index.html",
            "runtime": "season-alpha/main.mjs",
            "only_scene_route_change": "slot 4 ./e04-preview.html -> ./e04-paper-player.html",
        },
        "excluded": [
            "checked-in default launcher/source edits",
            "season-alpha/e04-preview.html and .mjs",
            "e04/authoring UI",
            "authoring-labs HTML",
            "tests and test results",
            ".git and .github",
            "CI package artifacts",
            "untracked generated integrity manifests from prior package builds",
            "environment/secret files",
        ],
    }
    provenance_bytes = (
        json.dumps(provenance, ensure_ascii=False, indent=2, sort_keys=True) + "\n"
    ).encode("utf-8")

    # mkdir is exclusive. If anything fails after this point, keep the partial
    # new directory for inspection; never remove or reuse a user-supplied path.
    output.mkdir(mode=0o755, parents=False, exist_ok=False)
    site = output / "site"
    site.mkdir(mode=0o755)
    for staged, contents in sorted(staged_files.items()):
        destination = site / PurePosixPath(staged)
        destination.parent.mkdir(mode=0o755, parents=True, exist_ok=True)
        destination.write_bytes(contents)
        destination.chmod(0o644)
    (output / "MANIFEST.sha256").write_bytes(manifest_bytes)
    (output / "MANIFEST.sha256").chmod(0o644)
    (output / "PROVENANCE.json").write_bytes(provenance_bytes)
    (output / "PROVENANCE.json").chmod(0o644)

    actual = {
        path.relative_to(site).as_posix()
        for path in site.rglob("*")
        if path.is_file()
    }
    if actual != set(staged_files):
        raise SystemExit(
            "Staged output differs from allowlist: "
            f"extra={sorted(actual-set(staged_files))}; "
            f"missing={sorted(set(staged_files)-actual)}"
        )

    print(f"PASS local Alpha player stage: {len(staged_files)} files, {len(SCENE_ENTRIES)} scene slots")
    print(f"source_head={source_head}")
    print(f"source_tree={source_tree}")
    print(f"manifest_sha256={manifest_digest}")
    print(f"output={output}")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, subprocess.CalledProcessError) as error:
        print(f"staging failed: {error}", file=sys.stderr)
        raise
