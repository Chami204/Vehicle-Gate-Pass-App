"""Odometer photo storage in the configured Google shared drive."""
import hashlib
from io import BytesIO
from threading import Lock

from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseUpload
from PIL import Image, ImageOps

FOLDER = "application/vnd.google-apps.folder"
_folder_lock = Lock()


def prepare_photo(data):
    if len(data) > 15 * 1024 * 1024:
        raise ValueError("Choose a photo smaller than 15 MB.")
    try:
        with Image.open(BytesIO(data)) as source:
            if source.width * source.height > 40_000_000:
                raise ValueError("Choose a photo under 40 megapixels.")
            source.draft("RGB", (2400, 2400))
            photo = ImageOps.exif_transpose(source)
            photo.thumbnail((1920, 1920))
            photo = photo.convert("RGB")
            for quality in (88, 82, 76):
                output = BytesIO()
                photo.save(output, format="JPEG", quality=quality, optimize=True)
                if output.tell() <= 300_000:
                    break
            return output.getvalue()
    except (OSError, Image.DecompressionBombError) as exc:
        raise ValueError("Choose a readable JPEG or PNG photo.") from exc


def drive_files(credentials):
    return build("drive", "v3", credentials=credentials, cache_discovery=False).files()


def query_text(text):
    return str(text).replace("\\", "\\\\").replace("'", "\\'")


def child_id(files, drive_id, parent, name, mime_type):
    query = (f"'{query_text(parent)}' in parents and trashed = false "
             f"and name = '{query_text(name)}' and mimeType = '{mime_type}'")
    result = files.list(q=query, corpora="drive", driveId=drive_id,
                        supportsAllDrives=True, includeItemsFromAllDrives=True,
                        fields="files(id)", pageSize=1).execute()
    return next((item["id"] for item in result["files"]), None)


def store_photo(files, root, folders, request_id, stage, mileage, data):
    destination = files.get(fileId=root, fields="driveId,mimeType",
                            supportsAllDrives=True).execute()
    if destination.get("mimeType") != FOLDER or not destination.get("driveId"):
        raise ValueError("Set odometer_folder_id to a folder in a Google shared drive.")
    drive_id = destination["driveId"]
    parent = root
    with _folder_lock:
        for name in folders:
            folder = child_id(files, drive_id, parent, name, FOLDER)
            if not folder:
                folder = files.create(
                    body={"name": name, "mimeType": FOLDER, "parents": [parent]},
                    supportsAllDrives=True, fields="id").execute()["id"]
            parent = folder
        digest = hashlib.sha256(data).hexdigest()[:16]
        name = f"{request_id}_{stage}_{mileage:g}km_{digest}.jpg"
        existing = child_id(files, drive_id, parent, name, "image/jpeg")
        if existing:
            return existing
        return files.create(
            body={"name": name, "parents": [parent]},
            media_body=MediaIoBaseUpload(BytesIO(data), mimetype="image/jpeg"),
            fields="id", supportsAllDrives=True).execute()["id"]
