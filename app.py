"""Vehicle Gate Pass Management System.

Google Sheets stores trip records. Google Drive stores required odometer photos.
Google service-account credentials are read only from Streamlit Secrets.
No Excel/local data file is created by this application.

Requisitioner vehicle status is checked in real time when the
requisitioner clicks "Check Status". No email is sent to the
requisitioner for vehicle arrival/availability status.
"""

from odometer_photos import drive_files, prepare_photo, store_photo
import base64
import re
import requests
import os
from collections.abc import Mapping
from pathlib import Path
import streamlit as st
import gspread
from google.oauth2.service_account import Credentials
from datetime import datetime, date, time, timedelta
import pandas as pd
import uuid
import time as time_module
from zoneinfo import ZoneInfo
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart


ASSETS = Path(__file__).resolve().parent / "assets"
LOGO = next((ASSETS / name for name in ("logo.png", "logo.jpg", "logo.jpeg", "logo.webp")
             if (ASSETS / name).is_file()), None)

st.set_page_config(
    page_title="Vehicle Gate Pass",
    page_icon=str(LOGO) if LOGO else "🚐",
    layout="wide",
)


SCOPES = [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive",
]

SHEET_NAME = "vehicle_gate_pass_data"


SHEET_HEADERS = {
    "Users": [
        "username",
        "name",
        "role",
        "password",
        "active",
        "email",
    ],

    "Departments": [
        "department",
        "manager_username",
        "manager_name",
        "manager_password",
        "active",
        "email",
    ],

    "Drivers": [
        "driver_username",
        "driver_name",
        "password",
        "active",
    ],

    "Vehicles": [
        "vehicle_number",
        "vehicle_type",
        "driver_username",
        "driver_name",
        "active",
    ],

    "GatePasses": [
        "request_id",
        "created_at",
        "requisitioner_name",
        "department",
        "manager_username",
        "companions",
        "duration_minutes",
        "destination",
        "purpose",
        "travel_date",
        "start_time",
        "end_time",
        "vehicle_number",
        "driver_username",
        "driver_name",
        "status",
        "manager_decision",
        "manager_approved_by",
        "manager_approved_at",
        "hr_decision",
        "hr_approved_by",
        "hr_approved_at",
        "security_released_by",
        "security_released_at",
        "start_mileage",
        "driver_started_at",
        "end_mileage",
        "distance_km",
        "driver_completed_at",
        "security_verified_by",
        "security_verified_at",
        "rejection_reason",
        "start_photo_id",
        "end_photo_id",
        "requisitioner_email",
        "plant",
    ],

    "ApprovalAudit": [
        "timestamp",
        "request_id",
        "username",
        "role",
        "action",
        "remarks",
    ],
}


ACTIVE_STATUSES = {
    "Pending Department Manager",
    "Pending Vehicle Allocation",
    "Pending HR",
    "Pending Security",
    "Vehicle Released",
    "Pending Security Start Mileage Verification",
    "Trip In Progress",
    "Pending Security Verification",
}


ROLES = [
    "Employee / Requisitioner",
    "Department Manager",
    "Vehicle Allocator",
    "HR Manager",
    "Security",
    "Driver",
    "Administration",
]


# ============================================================
# GOOGLE SHEETS
# ============================================================

@st.cache_resource
def get_credentials():

    required = [
        "type",
        "project_id",
        "private_key_id",
        "private_key",
        "client_email",
        "client_id",
        "auth_uri",
        "token_uri",
        "auth_provider_x509_cert_url",
        "client_x509_cert_url",
    ]

    source = st.secrets if "private_key" in st.secrets else st.secrets.get("google_service_account", {})
    missing = [
        key
        for key in required
        if key not in source
    ]

    if missing:
        raise RuntimeError(
            "Missing Google service-account secrets: "
            + ", ".join(missing)
        )

    info = {
        key: source[key]
        for key in required
    }

    info["client_id"] = str(
        info["client_id"]
    )

    if "universe_domain" in source:
        info["universe_domain"] = (
            source["universe_domain"]
        )

    credentials = Credentials.from_service_account_info(
        info,
        scopes=SCOPES,
    )

    return credentials


@st.cache_resource
def get_google_client():
    return gspread.authorize(get_credentials())


@st.cache_resource
def get_spreadsheet():

    client = get_google_client()

    sheet_id = str(
        st.secrets.get(
            "google_sheet_id",
            "",
        )
    ).strip()

    if sheet_id:
        return client.open_by_key(sheet_id)

    sheet_name = (
        str(
            st.secrets.get(
                "google_sheet_name",
                SHEET_NAME,
            )
        ).strip()
        or SHEET_NAME
    )

    return client.open(sheet_name)


def _api_call_with_backoff(
    operation,
    max_attempts=5,
):

    for attempt in range(max_attempts):

        try:
            return operation()

        except gspread.exceptions.APIError as exc:

            status = getattr(
                getattr(
                    exc,
                    "response",
                    None,
                ),
                "status_code",
                None,
            )

            if (
                status != 429
                or attempt == max_attempts - 1
            ):
                raise

            time_module.sleep(
                min(
                    2 ** attempt,
                    16,
                )
            )


@st.cache_resource
def get_or_create_worksheet(name):

    spreadsheet = get_spreadsheet()

    try:
        worksheet = spreadsheet.worksheet(name)

    except gspread.WorksheetNotFound:

        headers = SHEET_HEADERS[name]

        worksheet = spreadsheet.add_worksheet(
            title=name,
            rows=1000,
            cols=max(
                20,
                len(headers) + 2,
            ),
        )

        worksheet.append_row(
            headers,
            value_input_option="USER_ENTERED",
        )

        return worksheet

    current_headers = worksheet.row_values(1)
    if not current_headers:
        worksheet.append_row(SHEET_HEADERS[name], value_input_option="RAW")
    elif name == "GatePasses":
        missing = [key for key in ("start_photo_id", "end_photo_id", "requisitioner_email", "plant") if key not in current_headers]
        if missing:
            width = len(current_headers) + len(missing)
            if width > worksheet.col_count:
                worksheet.add_cols(width - worksheet.col_count)
            cell = gspread.utils.rowcol_to_a1(1, len(current_headers) + 1)
            worksheet.update(range_name=cell, values=[missing])

    return worksheet


READ_CACHE_TTL = 60


@st.cache_data(
    ttl=READ_CACHE_TTL,
    show_spinner=False,
)
def read_sheet(name):

    worksheet = get_or_create_worksheet(name)

    return pd.DataFrame(
        _api_call_with_backoff(
            worksheet.get_all_records
        )
    )


def invalidate_data_cache():

    read_sheet.clear()


def append_row(
    name,
    row_dict,
):

    worksheet = get_or_create_worksheet(name)

    headers = worksheet.row_values(1)

    _api_call_with_backoff(
        lambda: worksheet.append_row(
            [
                row_dict.get(
                    header,
                    "",
                )
                for header in headers
            ],
            value_input_option="USER_ENTERED",
        )
    )

    invalidate_data_cache()


def update_request(
    request_id,
    updates,
):

    worksheet = get_or_create_worksheet(
        "GatePasses"
    )

    headers = worksheet.row_values(1)
    request_ids = worksheet.col_values(headers.index("request_id") + 1)
    target_row = next((index for index, value in enumerate(request_ids[1:], 2)
                       if str(value).strip() == str(request_id).strip()), None)

    if target_row is None:

        raise ValueError(
            f"Request {request_id} was not found."
        )

    payload = []

    for key, value in updates.items():

        if key not in headers:
            raise ValueError(f"Missing GatePasses column: {key}")

        col = (
            headers.index(key) + 1
        )

        payload.append(
            {
                "range": gspread.utils.rowcol_to_a1(
                    target_row,
                    col,
                ),
                "values": [
                    [
                        ""
                        if value is None
                        else str(value)
                    ]
                ],
            }
        )

    if payload:

        _api_call_with_backoff(
            lambda: worksheet.batch_update(
                payload,
                raw=False,
            )
        )

    invalidate_data_cache()


def delete_request(request_id):

    """Permanently delete a GatePass row."""

    worksheet = get_or_create_worksheet(
        "GatePasses"
    )

    records = _api_call_with_backoff(
        worksheet.get_all_records
    )

    target_row = None

    for row_number, record in enumerate(
        records,
        start=2,
    ):

        if (
            str(
                record.get(
                    "request_id",
                    "",
                )
            ).strip().lower()
            == str(request_id)
            .strip()
            .lower()
        ):

            target_row = row_number
            break

    if target_row is None:

        invalidate_data_cache()

        raise ValueError(
            f"Request {request_id} was not found "
            "in the GatePasses Google Sheet."
        )

    _api_call_with_backoff(
        lambda: worksheet.delete_rows(
            target_row
        )
    )

    invalidate_data_cache()


def audit(
    request_id,
    username,
    role,
    action,
    remarks="",
):

    append_row(
        "ApprovalAudit",
        {
            "timestamp": now_str(),
            "request_id": request_id,
            "username": username,
            "role": role,
            "action": action,
            "remarks": remarks,
        },
    )


# ============================================================
# HELPERS
# ============================================================

def now_colombo():
    """Return the current Sri Lanka time as a timezone-aware datetime."""

    return datetime.now(
        ZoneInfo("Asia/Colombo")
    )


def now_str():
    return now_colombo().strftime(
        "%Y-%m-%d %H:%M:%S"
    )


def normalize_bool(value):

    return str(value).strip().lower() in {
        "yes",
        "true",
        "1",
        "active",
        "y",
    }


def parse_date(value):

    if isinstance(value, datetime):
        return value.date()

    if isinstance(value, date):
        return value

    text = str(value).strip()

    for fmt in (
        "%Y-%m-%d",
        "%d/%m/%Y",
        "%m/%d/%Y",
    ):

        try:
            return datetime.strptime(
                text,
                fmt,
            ).date()

        except ValueError:
            pass

    return None


def parse_time(value):

    if isinstance(value, time):
        return value

    text = str(value).strip()

    for fmt in (
        "%H:%M",
        "%H:%M:%S",
        "%I:%M %p",
    ):

        try:
            return datetime.strptime(
                text,
                fmt,
            ).time()

        except ValueError:
            pass

    return None


def generate_request_id():

    return (
        "VGP-"
        + datetime.now().strftime(
            "%Y%m%d"
        )
        + "-"
        + uuid.uuid4().hex[:6].upper()
    )


def active_records(dataframe):

    if (
        dataframe.empty
        or "active" not in dataframe.columns
    ):
        return dataframe

    return dataframe[
        dataframe["active"].apply(
            normalize_bool
        )
    ].copy()


def get_users():
    return active_records(
        read_sheet("Users")
    )


def get_departments():
    return active_records(
        read_sheet("Departments")
    )


def get_drivers():
    return active_records(
        read_sheet("Drivers")
    )


def get_vehicles():
    return active_records(
        read_sheet("Vehicles")
    )


def get_gatepasses():
    return read_sheet(
        "GatePasses"
    )


# ============================================================
# EMAIL
# ============================================================

def send_email(
    subject,
    body,
    recipient,
):

    try:

        sender = st.secrets[
            "gmail_sender"
        ]

        password = st.secrets[
            "gmail_password"
        ]

        message = MIMEMultipart()

        message["From"] = sender
        message["To"] = recipient
        message["Subject"] = subject

        message.attach(
            MIMEText(
                body,
                "plain",
            )
        )

        with smtplib.SMTP(
            "smtp.gmail.com",
            587,
        ) as server:

            server.starttls()

            server.login(
                sender,
                password,
            )

            server.send_message(
                message
            )

        return True

    except Exception as e:

        print(
            f"Email Error: {e}"
        )

        return False


# ============================================================
# EMAIL LOOKUPS
# ============================================================

def get_allocator_email():

    users = get_users()

    if users.empty:
        return None

    allocator = users[
        users["role"].astype(str)
        == "Vehicle Allocator"
    ]

    if allocator.empty:
        return None

    email = str(
        allocator.iloc[0].get(
            "email",
            "",
        )
    ).strip()

    return email if email else None


def get_security_email():

    users = get_users()

    if users.empty:
        return None

    security_users = users[
        users["role"]
        .astype(str)
        .str.strip()
        == "Security"
    ]

    if security_users.empty:
        return None

    email = str(
        security_users.iloc[0].get(
            "email",
            "",
        )
    ).strip()

    return email if email else None


def get_manager_email_by_username(
    username
):

    departments = get_departments()

    if departments.empty:
        return None

    username = str(
        username
    ).strip()

    matches = departments[
        departments["manager_username"]
        .astype(str)
        .str.strip()
        .str.lower()
        == username.lower()
    ]

    if matches.empty:
        return None

    email = str(
        matches.iloc[0].get(
            "email",
            "",
        )
    ).strip()

    return email if email else None


def get_hr_email():

    users = get_users()

    if users.empty:
        return None

    hr_users = users[
        users["role"]
        .astype(str)
        .str.strip()
        == "HR Manager"
    ]

    if hr_users.empty:
        return None

    email = str(
        hr_users.iloc[0].get(
            "email",
            "",
        )
    ).strip()

    return email if email else None


# ============================================================
# AUTHENTICATION
# ============================================================

def authenticate_user(
    username,
    password,
    role,
):

    users = get_users()

    if users.empty:
        return None

    username = str(
        username
    ).strip()

    password = str(
        password
    ).strip()

    role = str(
        role
    ).strip().lower()

    for _, row in users.iterrows():

        if (
            str(
                row.get(
                    "username",
                    "",
                )
            ).strip()
            == username
            and str(
                row.get(
                    "password",
                    "",
                )
            ).strip()
            == password
            and str(
                row.get(
                    "role",
                    "",
                )
            ).strip().lower()
            == role
            and normalize_bool(
                row.get(
                    "active",
                    "Yes",
                )
            )
        ):

            return row.to_dict()

    return None


def authenticate_manager(
    username,
    password,
):

    departments = get_departments()

    if departments.empty:
        return None

    username = str(
        username
    ).strip()

    password = str(
        password
    ).strip()

    for _, row in departments.iterrows():

        if (
            str(
                row.get(
                    "manager_username",
                    "",
                )
            ).strip()
            == username
            and str(
                row.get(
                    "manager_password",
                    "",
                )
            ).strip()
            == password
            and normalize_bool(
                row.get(
                    "active",
                    "Yes",
                )
            )
        ):

            return row.to_dict()

    return None


def authenticate_driver(
    username,
    password,
):

    drivers = get_drivers()

    if drivers.empty:
        return None

    username = str(
        username
    ).strip()

    password = str(
        password
    ).strip()

    for _, row in drivers.iterrows():

        if (
            str(
                row.get(
                    "driver_username",
                    "",
                )
            ).strip()
            == username
            and str(
                row.get(
                    "password",
                    "",
                )
            ).strip()
            == password
            and normalize_bool(
                row.get(
                    "active",
                    "Yes",
                )
            )
        ):

            return row.to_dict()

    return None


# ============================================================
# VEHICLE / FIXED DRIVER LOGIC
# ============================================================

def vehicle_driver(
    vehicle_number
):

    vehicles = get_vehicles()
    drivers = get_drivers()

    for _, vehicle in vehicles.iterrows():

        if (
            str(
                vehicle.get(
                    "vehicle_number",
                    "",
                )
            ).strip()
            == str(
                vehicle_number
            ).strip()
        ):

            driver_username = str(
                vehicle.get(
                    "driver_username",
                    "",
                )
            ).strip()

            driver_name = str(
                vehicle.get(
                    "driver_name",
                    "",
                )
            ).strip()

            if (
                driver_username
                and not driver_name
            ):

                for _, driver in drivers.iterrows():

                    if (
                        str(
                            driver.get(
                                "driver_username",
                                "",
                            )
                        ).strip()
                        == driver_username
                    ):

                        driver_name = str(
                            driver.get(
                                "driver_name",
                                "",
                            )
                        ).strip()

                        break

            return {
                "driver_username":
                    driver_username,

                "driver_name":
                    driver_name,
            }

    return None


def request_interval(row):

    travel_date = parse_date(
        row.get("travel_date")
    )

    start_time = parse_time(
        row.get("start_time")
    )

    end_time = parse_time(
        row.get("end_time")
    )

    if (
        not travel_date
        or not start_time
        or not end_time
    ):
        return None, None

    return (
        datetime.combine(
            travel_date,
            start_time,
        ),
        datetime.combine(
            travel_date,
            end_time,
        ),
    )


def vehicle_is_available(
    vehicle_number,
    travel_date,
    start_dt,
    end_dt,
    exclude_request_id=None,
):

    gatepasses = get_gatepasses()

    if gatepasses.empty:
        return True

    for _, row in gatepasses.iterrows():

        if (
            str(
                row.get(
                    "vehicle_number",
                    "",
                )
            ).strip()
            != str(
                vehicle_number
            ).strip()
        ):
            continue

        if (
            exclude_request_id
            and str(
                row.get(
                    "request_id",
                    "",
                )
            ).strip()
            == str(
                exclude_request_id
            ).strip()
        ):
            continue

        if (
            str(
                row.get(
                    "status",
                    "",
                )
            ).strip()
            not in ACTIVE_STATUSES
        ):
            continue

        row_date = parse_date(
            row.get("travel_date")
        )

        if row_date != travel_date:
            continue

        old_start, old_end = (
            request_interval(row)
        )

        if (
            old_start is None
            or old_end is None
        ):
            continue

        if (
            start_dt < old_end
            and end_dt > old_start
        ):
            return False

    return True


def available_vehicles_for_interval(
    travel_date,
    start_time,
    duration_minutes,
):

    start_dt = datetime.combine(
        travel_date,
        start_time,
    )

    end_dt = (
        start_dt
        + timedelta(
            minutes=duration_minutes
        )
    )

    if end_dt.date() != travel_date:
        return []

    result = []

    for _, vehicle in get_vehicles().iterrows():

        vehicle_number = str(
            vehicle.get(
                "vehicle_number",
                "",
            )
        ).strip()

        if not vehicle_number:
            continue

        if vehicle_is_available(
            vehicle_number,
            travel_date,
            start_dt,
            end_dt,
        ):

            driver_info = (
                vehicle_driver(
                    vehicle_number
                )
                or {}
            )

            result.append(
                {
                    "vehicle_number":
                        vehicle_number,

                    "vehicle_type":
                        str(
                            vehicle.get(
                                "vehicle_type",
                                "",
                            )
                        ).strip(),

                    "driver_username":
                        driver_info.get(
                            "driver_username",
                            str(
                                vehicle.get(
                                    "driver_username",
                                    "",
                                )
                            ).strip(),
                        ),

                    "driver_name":
                        driver_info.get(
                            "driver_name",
                            str(
                                vehicle.get(
                                    "driver_name",
                                    "",
                                )
                            ).strip(),
                        ),
                }
            )

    return result


# ============================================================
# REAL-TIME REQUISITIONER VEHICLE STATUS
# ============================================================

def get_requisitioner_vehicle_status(row):
    """
    Determine the vehicle's status at the exact moment the
    requisitioner checks the Request ID.

    Logic:

    1. Before scheduled departure:
       Departure time has not been reached.

    2. At or after scheduled departure:
       - Vehicle Released / later active trip stages =
         Vehicle is available.
       - Vehicle allocated but not yet released =
         Vehicle still hasn't arrived.
       - No vehicle allocated =
         Vehicle has not yet been allocated.

    3. Completed / rejected requests are handled separately.
    """

    current_dt = now_colombo()

    travel_date = parse_date(
        row.get("travel_date")
    )

    departure_time = parse_time(
        row.get("start_time")
    )

    vehicle_number = str(
        row.get(
            "vehicle_number",
            "",
        )
    ).strip()

    status = str(
        row.get(
            "status",
            "",
        )
    ).strip()

    if (
        not travel_date
        or not departure_time
    ):

        return {
            "message":
                "Vehicle arrival status cannot be determined "
                "because the travel date or departure time is invalid.",

            "type":
                "error",

            "checked_at":
                current_dt,

            "departure_dt":
                None,
        }

    departure_dt = datetime.combine(
        travel_date,
        departure_time,
    ).replace(
        tzinfo=ZoneInfo(
            "Asia/Colombo"
        )
    )

    # --------------------------------------------------------
    # REQUEST DATE IS IN THE FUTURE
    # --------------------------------------------------------

    if current_dt < departure_dt:

        remaining = (
            departure_dt
            - current_dt
        )

        total_seconds = int(
            remaining.total_seconds()
        )

        hours = total_seconds // 3600

        minutes = (
            total_seconds % 3600
        ) // 60

        if hours > 0:

            remaining_text = (
                f"{hours} hour(s) "
                f"and {minutes} minute(s)"
            )

        else:

            remaining_text = (
                f"{minutes} minute(s)"
            )

        return {
            "message":
                "⏳ The scheduled departure time has not been reached yet.",

            "detail":
                f"Vehicle departure is scheduled for "
                f"{departure_dt.strftime('%d %b %Y at %H:%M')} "
                f"({remaining_text} remaining).",

            "type":
                "before_departure",

            "checked_at":
                current_dt,

            "departure_dt":
                departure_dt,
        }

    # --------------------------------------------------------
    # REQUEST HAS BEEN REJECTED
    # --------------------------------------------------------

    if status in {
        "Rejected by Department Manager",
        "Rejected by HR",
    }:

        return {
            "message":
                "❌ This vehicle request was rejected.",

            "detail":
                f"Current request status: {status}",

            "type":
                "error",

            "checked_at":
                current_dt,

            "departure_dt":
                departure_dt,
        }

    # --------------------------------------------------------
    # NO VEHICLE HAS BEEN ALLOCATED
    # --------------------------------------------------------

    if not vehicle_number:

        return {
            "message":
                "🟠 Vehicle has not been allocated yet.",

            "detail":
                "The scheduled departure time has arrived, "
                "but a vehicle has not yet been assigned to this request.",

            "type":
                "warning",

            "checked_at":
                current_dt,

            "departure_dt":
                departure_dt,
        }

    # --------------------------------------------------------
    # VEHICLE HAS REACHED THE RELEASE / TRIP STAGE
    # --------------------------------------------------------

    vehicle_available_statuses = {
        "Vehicle Released",
        "Pending Security Start Mileage Verification",
        "Trip In Progress",
        "Pending Security Verification",
    }

    if status in vehicle_available_statuses:

        return {
            "message":
                "🟢 Vehicle is available.",

            "detail":
                f"Vehicle **{vehicle_number}** is available "
                f"for this request.",

            "type":
                "success",

            "checked_at":
                current_dt,

            "departure_dt":
                departure_dt,
        }

    # --------------------------------------------------------
    # VEHICLE HAS NOT YET ARRIVED / BEEN RELEASED
    # --------------------------------------------------------

    return {
        "message":
            "🟠 Vehicle still hasn't arrived.",

        "detail":
            f"Vehicle **{vehicle_number}** has been allocated, "
            "but Security has not yet released the vehicle.",

        "type":
            "warning",

        "checked_at":
            current_dt,

        "departure_dt":
            departure_dt,
    }


# ============================================================
# SESSION / LOGIN
# ============================================================

def logout():

    for key in list(
        st.session_state.keys()
    ):

        del st.session_state[key]

    st.rerun()


def login_portal(role):

    st.subheader(
        f"{role} Login"
    )

    if role == "Department Manager":

        username = st.text_input(
            "Manager Username",
            key="manager_username_login",
        )

        password = st.text_input(
            "Manager Password",
            type="password",
            key="manager_password_login",
        )

        if st.button(
            "Login",
            key="manager_login_button",
        ):

            user = authenticate_manager(
                username,
                password,
            )

            if user:

                st.session_state.logged_in = True
                st.session_state.role = role
                st.session_state.username = (
                    username.strip()
                )
                st.session_state.user = user

                st.rerun()

            else:
                st.error(
                    "Invalid manager username or password."
                )

    elif role == "Driver":

        username = st.text_input(
            "Driver Username",
            key="driver_username_login",
        )

        password = st.text_input(
            "Driver Password",
            type="password",
            key="driver_password_login",
        )

        if st.button(
            "Login",
            key="driver_login_button",
        ):

            user = authenticate_driver(
                username,
                password,
            )

            if user:

                st.session_state.logged_in = True
                st.session_state.role = role
                st.session_state.username = (
                    username.strip()
                )
                st.session_state.user = user

                st.rerun()

            else:
                st.error(
                    "Invalid driver username or password."
                )

    else:

        username = st.text_input(
            "Username",
            key=f"{role}_username_login",
        )

        password = st.text_input(
            "Password",
            type="password",
            key=f"{role}_password_login",
        )

        if st.button(
            "Login",
            key=f"{role}_login_button",
        ):

            user = authenticate_user(
                username,
                password,
                role,
            )

            if user:

                st.session_state.logged_in = True
                st.session_state.role = role
                st.session_state.username = (
                    username.strip()
                )
                st.session_state.user = user

                st.rerun()

            else:
                st.error(
                    "Invalid username or password."
                )


# ============================================================
# EMPLOYEE / REQUISITIONER
# ============================================================

def company_email(value):
    address = str(value).strip().lower()
    local, separator, domain = address.partition("@")
    if (separator and domain == "alumexgroup.com" and len(local) <= 64
            and re.fullmatch(r"[a-z0-9_][a-z0-9_+.'-]*", local)
            and not local.endswith(".") and ".." not in local):
        return address
    return ""


def requisitioner_login():
    st.subheader("Requisitioner email login")
    with st.form("requisitioner_login_form"):
        email = st.text_input("Company email", placeholder="name@alumexgroup.com")
        submitted = st.form_submit_button("Continue to vehicle requests")
    if submitted:
        address = company_email(email)
        if not address:
            st.error("Your email address is not valid. This is for company use only.")
            return
        st.session_state.update(logged_in=True, role="Employee / Requisitioner",
                                username=address, requisitioner_email=address)
        st.rerun()


@st.cache_data(ttl=60, show_spinner=False)
def get_plants():
    # Plants is a single column of values starting at A1, without a header.
    try:
        sheet = get_spreadsheet().worksheet("Plants")
    except gspread.WorksheetNotFound:
        return []
    values = _api_call_with_backoff(lambda: sheet.col_values(1))
    return list(dict.fromkeys(v.strip() for v in values if v.strip()))


def _store_pending_request(
    draft
):

    st.session_state[
        "pending_vehicle_request"
    ] = draft

    st.session_state[
        "transfer_reminder_snooze_until"
    ] = None


def _clear_pending_request():

    st.session_state.pop(
        "pending_vehicle_request",
        None,
    )

    st.session_state.pop(
        "transfer_reminder_snooze_until",
        None,
    )


@st.dialog(
    "⚠️ Vehicle Request Not Yet Transferred",
    width="medium",
)
def transfer_reminder_dialog():

    draft = st.session_state.get(
        "pending_vehicle_request"
    )

    if not draft:
        return

    st.warning(
        "You have completed a vehicle request, but it has NOT been "
        "transferred to the company Google Sheet yet."
    )

    st.write(
        f"**Request:** {draft['request_id']}\n\n"
        f"**Date:** {draft['travel_date']}\n\n"
        f"**Required Time:** {draft['start_time']} - {draft['end_time']}\n\n"
        f"**Duration:** {draft['duration_minutes']} minutes"
    )

    st.info(
        "The request is currently stored only in this browser session. "
        "Managers and HR will not see it until you transfer it."
    )

    c1, c2 = st.columns(2)

    with c1:

        if st.button(
            "Transfer Data Now",
            type="primary",
            use_container_width=True,
        ):

            st.session_state[
                "transfer_from_reminder"
            ] = True

            st.rerun()

    with c2:

        if st.button(
            "Continue Editing",
            use_container_width=True,
        ):

            st.session_state[
                "transfer_reminder_snooze_until"
            ] = (
                datetime.now()
                + timedelta(seconds=30)
            ).isoformat()

            st.rerun()


def maybe_show_transfer_reminder():

    draft = st.session_state.get(
        "pending_vehicle_request"
    )

    if not draft:
        return

    snooze = st.session_state.get(
        "transfer_reminder_snooze_until"
    )

    if snooze:

        try:

            if (
                datetime.now()
                < datetime.fromisoformat(
                    snooze
                )
            ):
                return

        except ValueError:
            pass

    transfer_reminder_dialog()


def _transfer_pending_request():

    draft = st.session_state.get(
        "pending_vehicle_request"
    )

    if not draft:
        return False

    email = company_email(st.session_state.get("requisitioner_email", ""))
    if (not email or st.session_state.get("role") != "Employee / Requisitioner"
            or not st.session_state.get("logged_in")
            or email != draft["row"].get("requisitioner_email")
            or not draft["row"].get("plant")):
        _clear_pending_request()
        st.error("Sign in with your company email and prepare a new request with a plant.")
        return False

    if st.session_state.get(
        "_vehicle_transfer_in_progress",
        False,
    ):

        st.warning(
            "The request is already being transferred. Please wait."
        )

        return False

    st.session_state[
        "_vehicle_transfer_in_progress"
    ] = True

    try:

        read_sheet.clear()

        append_row(
            "GatePasses",
            draft["row"],
        )

        # Once saved, notification failures must never resubmit the gate pass.
        _clear_pending_request()
        st.session_state.pop("transfer_from_reminder", None)
        tracking = draft["request_id"]
        email_sent = send_email(
            subject=f"Vehicle request received – {tracking}",
            body=(f"Your vehicle request has been submitted.\n\nTracking number: {tracking}\n"
                  f"Plant: {draft['row']['plant']}\nTravel date: {draft['travel_date']}\n\n"
                  "Enter this number in Check Gate Pass Status to follow your request."),
            recipient=email,
        )
        st.session_state["request_receipt"] = (tracking, email_sent)
        try:
            manager_username = str(
                draft["row"].get(
                    "manager_username",
                    "",
                )
            ).strip()

            manager_email = (
                get_manager_email_by_username(
                    manager_username
                )
            )

            if manager_email:

                email_sent = send_email(
                    subject=(
                        f"Vehicle Request Awaiting Approval - "
                        f"{draft['request_id']}"
                    ),

                    body=(
                        "A new vehicle request has been submitted "
                        "and is awaiting Department Manager approval.\n\n"

                        f"Request ID: {draft['request_id']}\n"
                        f"Employee: "
                        f"{draft['row'].get('requisitioner_name', '')}\n"
                        f"Department: "
                        f"{draft['row'].get('department', '')}\n"
                        f"Manager Username: {manager_username}\n\n"

                        f"Destination: "
                        f"{draft['row'].get('destination', '')}\n"
                        f"Purpose: "
                        f"{draft['row'].get('purpose', '')}\n\n"

                        f"Travel Date: "
                        f"{draft['row'].get('travel_date', '')}\n"
                        f"Required Time: "
                        f"{draft['row'].get('start_time', '')} - "
                        f"{draft['row'].get('end_time', '')}\n"
                        f"Duration: "
                        f"{draft['row'].get('duration_minutes', '')} minutes\n\n"

                        "Please log in to the Vehicle Gate Pass "
                        "Management System and review this request."
                    ),

                    recipient=manager_email,
                )

                if email_sent:

                    st.success(
                        f"Email sent successfully to Department Manager: "
                        f"{manager_email}"
                    )

                else:

                    st.warning(
                        "Request was saved, but the email to the "
                        "Department Manager could not be sent."
                    )

            else:

                st.warning(
                    f"Request was saved, but no email address was found "
                    f"for Department Manager '{manager_username}'. "
                    f"Please check the Departments sheet."
                )

            audit(
                draft["request_id"],
                email,
                "Employee / Requisitioner",
                "Request Submitted",
                "Vehicle will be allocated after Department Manager approval.",
            )

        except Exception:
            st.session_state["request_followup_warning"] = (
                "The request was saved, but a manager notification or audit step failed. "
                "Please give the tracking number to your administrator."
            )

        return True

    finally:

        st.session_state[
            "_vehicle_transfer_in_progress"
        ] = False


# ============================================================
# REQUISITIONER STATUS CHECKER
# ============================================================

def requisitioner_status_checker():

    st.subheader(
        "🔎 Check Gate Pass Status"
    )

    st.write(
        "Enter the Request ID you received after submitting "
        "your vehicle request."
    )

    request_id = st.text_input(
        "Request ID",
        placeholder="Example: VGP-20260821-ABC123",
        key="requisitioner_status_request_id",
    ).strip()

    if st.button(
        "🔎 Check Status",
        type="primary",
        key="check_requisitioner_status",
    ):

        if not request_id:

            st.warning(
                "Please enter your Request ID."
            )

            return

        # ====================================================
        # IMPORTANT:
        # Always clear the 60-second cache before checking.
        #
        # This makes sure the requisitioner sees the latest
        # vehicle/security status from Google Sheets.
        # ====================================================

        invalidate_data_cache()

        dataframe = get_gatepasses()

        if dataframe.empty:

            st.error(
                "No vehicle requests are currently available."
            )

            return

        matches = dataframe[
            dataframe["request_id"]
            .astype(str)
            .str.strip()
            .str.upper()
            == request_id.upper()
        ]

        if matches.empty:

            st.error(
                "Request ID not found. "
                "Please check the Request ID and try again."
            )

            return

        row = matches.iloc[0]

        status = str(
            row.get(
                "status",
                "",
            )
        ).strip()

        # ====================================================
        # GET REAL-TIME VEHICLE STATUS
        # ====================================================

        vehicle_status = (
            get_requisitioner_vehicle_status(
                row
            )
        )

        checked_at = (
            vehicle_status["checked_at"]
        )

        departure_dt = (
            vehicle_status["departure_dt"]
        )

        st.success(
            f"Request found: **{request_id}**"
        )

        st.caption(
            "Status checked at "
            f"**{checked_at.strftime('%d %b %Y, %H:%M:%S')} "
            "Sri Lanka time**"
        )

        st.divider()

        # ====================================================
        # VEHICLE AVAILABILITY MESSAGE
        # ====================================================

        st.subheader(
            "🚐 Vehicle Arrival / Availability"
        )

        status_type = vehicle_status[
            "type"
        ]

        if status_type == "success":

            st.success(
                vehicle_status["message"]
            )

            st.write(
                vehicle_status["detail"]
            )

        elif status_type == "warning":

            st.warning(
                vehicle_status["message"]
            )

            st.write(
                vehicle_status["detail"]
            )

        elif status_type == "before_departure":

            st.info(
                vehicle_status["message"]
            )

            st.write(
                vehicle_status["detail"]
            )

        else:

            st.error(
                vehicle_status["message"]
            )

            st.write(
                vehicle_status.get(
                    "detail",
                    "",
                )
            )

        # ====================================================
        # REQUEST INFORMATION
        # ====================================================

        st.divider()

        st.subheader(
            "📋 Gate Pass Details"
        )

        col1, col2 = st.columns(2)

        with col1:

            st.write(
                f"**Requisitioner:** "
                f"{row.get('requisitioner_name', '')}"
            )

            st.write(
                f"**Department:** "
                f"{row.get('department', '')}"
            )

            st.write(
                f"**Travel Date:** "
                f"{row.get('travel_date', '')}"
            )

            st.write(
                f"**Destination:** "
                f"{row.get('destination', '')}"
            )

            st.write(
                f"**Purpose:** "
                f"{row.get('purpose', '')}"
            )

        with col2:

            st.write(
                f"**Vehicle:** "
                f"{row.get('vehicle_number', '') or 'Not allocated yet'}"
            )

            st.write(
                f"**Driver:** "
                f"{row.get('driver_name', '') or 'Not allocated yet'}"
            )

            st.write(
                f"**Vehicle Time:** "
                f"{row.get('start_time', '')} - "
                f"{row.get('end_time', '')}"
            )

            st.write(
                f"**System Status:** "
                f"{status}"
            )

        # ====================================================
        # APPROVAL PROGRESS
        # ====================================================

        st.divider()

        st.subheader(
            "Approval Progress"
        )

        manager_decision = str(
            row.get(
                "manager_decision",
                "",
            )
        ).strip()

        hr_decision = str(
            row.get(
                "hr_decision",
                "",
            )
        ).strip()

        if manager_decision == "Approved":

            st.success(
                "✅ Department Manager: Approved"
            )

        elif manager_decision == "Rejected":

            st.error(
                "❌ Department Manager: Rejected"
            )

        else:

            st.info(
                "⏳ Department Manager: Pending"
            )

        if row.get(
            "vehicle_number",
            "",
        ):

            st.success(
                "✅ Vehicle Allocation: Completed"
            )

        else:

            st.info(
                "⏳ Vehicle Allocation: Pending"
            )

        if hr_decision == "Approved":

            st.success(
                "✅ HR Manager: Approved"
            )

        elif hr_decision == "Rejected":

            st.error(
                "❌ HR Manager: Rejected"
            )

        else:

            st.info(
                "⏳ HR Manager: Pending"
            )

        if status in [
            "Pending Security",
            "Vehicle Released",
            "Trip In Progress",
            "Pending Security Verification",
            "Completed",
        ]:

            st.success(
                "✅ Security Stage: Reached"
            )

        if status == "Completed":

            st.success(
                "🎉 Gate Pass process completed."
            )

        rejection_reason = str(
            row.get(
                "rejection_reason",
                "",
            )
        ).strip()

        if rejection_reason:

            st.error(
                f"**Reason:** {rejection_reason}"
            )


# ============================================================
# EMPLOYEE PORTAL
# ============================================================

def employee_portal():

    email = company_email(st.session_state.get("requisitioner_email", ""))
    if not (email and st.session_state.get("logged_in")
            and st.session_state.get("role") == "Employee / Requisitioner"):
        requisitioner_login()
        return

    receipt = st.session_state.get("request_receipt")
    if receipt:
        tracking, sent = receipt
        st.success(f"Last submitted request · Tracking number: {tracking}")
        if sent:
            st.caption(f"Tracking email sent to {email}.")
        else:
            st.warning("Your request was saved, but the tracking email could not be sent. Keep the number above.")
    followup_warning = st.session_state.pop("request_followup_warning", "")
    if followup_warning:
        st.warning(followup_warning)

    st.header(
        "🚐 Vehicle Requisition"
    )

    st.caption(
        "Enter the date and exact time you need the vehicle. "
        "The Vehicle Allocator will select an available vehicle "
        "for your requested time."
    )

    st.divider()

    requisitioner_status_checker()

    st.divider()

    st.subheader(
        "📝 Submit a New Vehicle Request"
    )

    if st.session_state.get(
        "transfer_from_reminder"
    ):

        try:

            with st.spinner(
                "Transferring request..."
            ):

                if _transfer_pending_request():

                    st.success(
                        "The request has been transferred "
                        "to Google Sheets successfully."
                    )

                    st.rerun()

        except Exception as error:

            st.error(
                "The request could not be transferred "
                "to Google Sheets."
            )

            st.exception(error)

    maybe_show_transfer_reminder()

    departments = get_departments()

    if (
        departments.empty
        or "department"
        not in departments.columns
    ):

        st.error(
            "No departments are configured "
            "in the Departments sheet."
        )

        return

    department_names = sorted(
        [
            str(v).strip()
            for v in departments[
                "department"
            ].tolist()
            if str(v).strip()
        ]
    )

    plants = get_plants()
    if not plants:
        st.warning("Add at least one plant in the Plants sheet, starting in cell A1.")
        return

    with st.form(
        "vehicle_request_form"
    ):

        col1, col2 = st.columns(2)

        with col1:

            requisitioner = st.text_input(
                "Requisitioner Name *"
            )

            plant = st.selectbox("Plant *", plants, index=None, placeholder="Select your plant")

            department = st.selectbox(
                "Department *",
                department_names,
            )

            companions = st.text_area(
                "Person(s) travelling with you",
                placeholder=(
                    "Enter names separated by commas"
                ),
            )

            destination = st.text_input(
                "Where are you going? *"
            )

            purpose = st.text_area(
                "Purpose of travel *"
            )

        with col2:

            travel_date = st.date_input(
                "Travel Date *",
                min_value=date.today(),
            )

            requested_start_time = st.time_input(
                "Vehicle Required From *",
                value=time(8, 0),
                step=timedelta(
                    minutes=30
                ),
            )

            # Expected duration: selectable in 30-minute increments
            # from 30 minutes up to 24 hours.
            duration_options = {
                "30 minutes": 30,
            }
            
            for minutes in range(60, 24 * 60 + 1, 30):
                hours = minutes / 60
            
                if hours.is_integer():
                    label = f"{int(hours)} hours"
                else:
                    label = f"{hours:g} hours"
            
                duration_options[label] = minutes
            
            duration_label = st.selectbox(
                "Expected duration *",
                list(duration_options.keys()),
                key="expected_duration",
            )
            
            duration_minutes = duration_options[duration_label]

            requested_start_dt = (
                datetime.combine(
                    travel_date,
                    requested_start_time,
                )
            )

            requested_end_dt = (
                requested_start_dt
                + timedelta(
                    minutes=duration_minutes
                )
            )

            if (
                requested_end_dt.date()
                == travel_date
            ):

                st.info(
                    f"Vehicle required from "
                    f"**{requested_start_dt.strftime('%H:%M')}** "
                    f"to "
                    f"**{requested_end_dt.strftime('%H:%M')}**."
                )

            else:

                st.error(
                    "The requested duration extends into the next day. "
                    "Please choose an earlier start time or shorter duration."
                )

        st.divider()

        st.info(
            "Your requested date and time will be sent for approval. "
            "After approval, the Vehicle Allocator will select a vehicle "
            "and its permanently assigned driver that are available during "
            "this exact period."
        )

        prepared = st.form_submit_button(
            "Review Request & Prepare Transfer",
            type="primary",
        )

    if prepared:

        if (
            not plant
            or not requisitioner.strip()
            or not destination.strip()
            or not purpose.strip()
        ):

            st.error(
                "Please complete all required fields."
            )

            return

        if (
            requested_end_dt.date()
            != travel_date
        ):

            st.error(
                "The requested vehicle time "
                "cannot extend into the next day."
            )

            return

        manager = None

        for _, row in departments.iterrows():

            if (
                str(
                    row.get(
                        "department",
                        "",
                    )
                ).strip()
                == department
            ):

                manager = row.to_dict()
                break

        if not manager:

            st.error(
                "No manager is configured "
                "for this department."
            )

            return

        request_id = generate_request_id()

        row = {

            "request_id":
                request_id,

            "created_at":
                now_str(),

            "requisitioner_name":
                requisitioner.strip(),

            "requisitioner_email": email,
            "plant": plant,

            "department":
                department,

            "manager_username":
                str(
                    manager.get(
                        "manager_username",
                        "",
                    )
                ).strip(),

            "companions":
                companions.strip(),

            "duration_minutes":
                duration_minutes,

            "destination":
                destination.strip(),

            "purpose":
                purpose.strip(),

            "travel_date":
                travel_date.isoformat(),

            "start_time":
                requested_start_time.strftime(
                    "%H:%M"
                ),

            "end_time":
                requested_end_dt.strftime(
                    "%H:%M"
                ),

            "vehicle_number":
                "",

            "driver_username":
                "",

            "driver_name":
                "",

            "status":
                "Pending Department Manager",

            "manager_decision":
                "Pending",

            "manager_approved_by":
                "",

            "manager_approved_at":
                "",

            "hr_decision":
                "Pending",

            "hr_approved_by":
                "",

            "hr_approved_at":
                "",

            "security_released_by":
                "",

            "security_released_at":
                "",

            "start_mileage":
                "",

            "driver_started_at":
                "",

            "end_mileage":
                "",

            "distance_km":
                "",

            "driver_completed_at":
                "",

            "security_verified_by":
                "",

            "security_verified_at":
                "",

            "rejection_reason":
                "",
        }

        _store_pending_request(
            {
                "request_id":
                    request_id,

                "travel_date":
                    travel_date.isoformat(),

                "start_time":
                    requested_start_time.strftime(
                        "%H:%M"
                    ),

                "end_time":
                    requested_end_dt.strftime(
                        "%H:%M"
                    ),

                "duration_minutes":
                    duration_minutes,

                "row":
                    row,

                "manager_name":
                    manager.get(
                        "manager_name",
                        manager.get(
                            "manager_username",
                            "Manager",
                        ),
                    ),
            }
        )

        st.rerun()

    draft = st.session_state.get(
        "pending_vehicle_request"
    )

    if not draft:
        return

    st.divider()

    st.subheader(
        "📋 Final Transfer Point"
    )

    st.warning(
        "Your request is ready, but it has not been sent to Google Sheets. "
        "Click the button below to officially submit it."
    )

    review = pd.DataFrame(
        [
            {
                "Request ID":
                    draft["request_id"],

                "Requisitioner":
                    draft["row"][
                        "requisitioner_name"
                    ],

                "Plant": draft["row"].get("plant", ""),
                "Email": draft["row"].get("requisitioner_email", ""),

                "Department":
                    draft["row"][
                        "department"
                    ],

                "Destination":
                    draft["row"][
                        "destination"
                    ],

                "Purpose":
                    draft["row"][
                        "purpose"
                    ],

                "Date":
                    draft["travel_date"],

                "Required Time":
                    (
                        f"{draft['start_time']} - "
                        f"{draft['end_time']}"
                    ),

                "Duration":
                    (
                        f"{draft['duration_minutes']} "
                        "minutes"
                    ),

                "Vehicle":
                    "To be allocated",

                "Driver":
                    "To be allocated",
            }
        ]
    )

    st.dataframe(
        review,
        use_container_width=True,
        hide_index=True,
    )

    if st.button(
        "🚀 TRANSFER DATA TO GOOGLE SHEET",
        type="primary",
        use_container_width=True,
        key="transfer_pending_request",
    ):

        try:

            with st.spinner(
                "Transferring request..."
            ):

                if _transfer_pending_request():

                    st.success(
                        f"Request {draft['request_id']} "
                        "has been transferred successfully."
                    )

                    st.info(
                        "Approval route: "
                        f"{draft['manager_name']} → "
                        "Vehicle Allocator → "
                        "HR Manager → Security"
                    )

                    st.rerun()

        except Exception as error:

            st.error(
                "The request could not be transferred "
                "to Google Sheets."
            )

            st.exception(error)


# ============================================================
# DEPARTMENT MANAGER
# ============================================================

def manager_portal():

    user = st.session_state.get(
        "user",
        {},
    )

    username = st.session_state.get(
        "username",
        "",
    )

    st.header(
        "👤 Department Manager"
    )

    st.caption(
        f"Department: {user.get('department', '')} | "
        f"Manager: "
        f"{user.get('manager_name', username)}"
    )

    dataframe = get_gatepasses()

    if dataframe.empty:

        st.info(
            "No vehicle requests found."
        )

        return

    department = str(
        user.get(
            "department",
            "",
        )
    ).strip()

    manager_username = str(
        user.get(
            "manager_username",
            username,
        )
    ).strip()

    pending = dataframe[
        (
            dataframe["status"].astype(str)
            == "Pending Department Manager"
        )
        & (
            (
                dataframe[
                    "manager_username"
                ]
                .astype(str)
                .str.strip()
                == manager_username
            )
            |
            (
                dataframe[
                    "department"
                ]
                .astype(str)
                .str.strip()
                == department
            )
        )
    ]

    if pending.empty:

        st.success(
            "No pending requests for your department."
        )

        return

    for _, row in pending.iterrows():

        request_id = str(
            row.get(
                "request_id",
                "",
            )
        )

        with st.expander(
            f"{request_id} — "
            f"{row.get('requisitioner_name', '')} — "
            f"{row.get('travel_date', '')}"
        ):

            col1, col2 = st.columns(2)

            with col1:

                st.write(
                    f"**Department:** "
                    f"{row.get('department', '')}"
                )

                st.write(
                    f"**Destination:** "
                    f"{row.get('destination', '')}"
                )

                st.write(
                    f"**Purpose:** "
                    f"{row.get('purpose', '')}"
                )

                st.write(
                    f"**Passengers:** "
                    f"{row.get('companions', '')}"
                )

            with col2:

                st.write(
                    f"**Date:** "
                    f"{row.get('travel_date', '')}"
                )

                st.write(
                    f"**Requested Vehicle Time:** "
                    f"{row.get('start_time', '')} - "
                    f"{row.get('end_time', '')}"
                )

                st.write(
                    f"**Expected Duration:** "
                    f"{row.get('duration_minutes', '')} minutes"
                )

                st.info(
                    "The Vehicle Allocator will select an available vehicle "
                    "for this requested time."
                )

            reason = st.text_input(
                "Remarks / rejection reason",
                key=f"manager_reason_{request_id}",
            )

            col_a, col_b = st.columns(2)

            with col_a:

                if st.button(
                    "Approve",
                    key=f"manager_approve_{request_id}",
                ):

                    update_request(
                        request_id,
                        {
                            "status":
                                "Pending Vehicle Allocation",

                            "manager_decision":
                                "Approved",

                            "manager_approved_by":
                                username,

                            "manager_approved_at":
                                now_str(),
                        },
                    )

                    allocator_email = (
                        get_allocator_email()
                    )

                    if allocator_email:

                        send_email(
                            subject=(
                                f"Vehicle Allocation Required - "
                                f"{request_id}"
                            ),

                            body=(
                                f"A vehicle request is awaiting allocation.\n\n"
                                f"Request ID: {request_id}\n"
                                f"Employee: "
                                f"{row.get('requisitioner_name', '')}\n"
                                f"Department: "
                                f"{row.get('department', '')}\n"
                                f"Date: "
                                f"{row.get('travel_date', '')}\n"
                                f"Requested Time: "
                                f"{row.get('start_time', '')} - "
                                f"{row.get('end_time', '')}\n\n"
                                f"Please log in to the Vehicle "
                                f"Gate Pass System."
                            ),

                            recipient=allocator_email,
                        )

                    audit(
                        request_id,
                        username,
                        "Department Manager",
                        "Manager Approved",
                        reason,
                    )

                    st.success(
                        "Request approved and sent "
                        "to the Vehicle Allocator."
                    )

                    st.rerun()

            with col_b:

                if st.button(
                    "Reject",
                    key=f"manager_reject_{request_id}",
                ):

                    update_request(
                        request_id,
                        {
                            "status":
                                "Rejected by Department Manager",

                            "manager_decision":
                                "Rejected",

                            "manager_approved_by":
                                username,

                            "manager_approved_at":
                                now_str(),

                            "rejection_reason":
                                reason,
                        },
                    )

                    audit(
                        request_id,
                        username,
                        "Department Manager",
                        "Manager Rejected",
                        reason,
                    )

                    st.warning(
                        "Request rejected."
                    )

                    st.rerun()


# ============================================================
# VEHICLE ALLOCATOR
# ============================================================

def vehicle_allocator_portal():

    username = st.session_state.get(
        "username",
        "",
    )

    user = st.session_state.get(
        "user",
        {},
    )

    st.header(
        "🚐 Vehicle Allocator"
    )

    st.caption(
        f"Vehicle Allocator: "
        f"{user.get('name', username)}"
    )

    dataframe = get_gatepasses()

    if dataframe.empty:

        st.info(
            "No vehicle requests found."
        )

        return

    pending = dataframe[
        dataframe["status"].astype(str)
        == "Pending Vehicle Allocation"
    ]

    if pending.empty:

        st.success(
            "No requests are awaiting vehicle allocation."
        )

    for _, row in pending.iterrows():

        request_id = str(
            row.get(
                "request_id",
                "",
            )
        )

        travel_date = parse_date(
            row.get(
                "travel_date"
            )
        )

        try:

            duration_minutes = int(
                float(
                    row.get(
                        "duration_minutes",
                        0,
                    )
                )
            )

        except (
            ValueError,
            TypeError,
        ):

            duration_minutes = 0

        requested_start = parse_time(
            row.get(
                "start_time"
            )
        )

        requested_end = parse_time(
            row.get(
                "end_time"
            )
        )

        with st.expander(
            f"{request_id} — "
            f"{row.get('requisitioner_name', '')} — "
            f"{row.get('travel_date', '')}"
        ):

            col1, col2 = st.columns(2)

            with col1:

                st.write(
                    f"**Requisitioner:** "
                    f"{row.get('requisitioner_name', '')}"
                )

                st.write(
                    f"**Department:** "
                    f"{row.get('department', '')}"
                )

                st.write(
                    f"**Destination:** "
                    f"{row.get('destination', '')}"
                )

                st.write(
                    f"**Purpose:** "
                    f"{row.get('purpose', '')}"
                )

                st.write(
                    f"**Passengers:** "
                    f"{row.get('companions', '')}"
                )

            with col2:

                st.write(
                    f"**Travel Date:** "
                    f"{row.get('travel_date', '')}"
                )

                st.write(
                    f"**Requested Vehicle Time:** "
                    f"{row.get('start_time', '')} - "
                    f"{row.get('end_time', '')}"
                )

                st.write(
                    f"**Duration:** "
                    f"{duration_minutes} minutes"
                )

                st.success(
                    "Department Manager: Approved"
                )

            if (
                not travel_date
                or not requested_start
                or duration_minutes <= 0
            ):

                st.error(
                    "The travel date, requested start time, "
                    "or duration is invalid."
                )

                continue

            requested_start_dt = datetime.combine(
                travel_date,
                requested_start,
            )

            calculated_end_dt = (
                requested_start_dt
                + timedelta(
                    minutes=duration_minutes
                )
            )

            allocator_start_time = st.time_input(
                "Departure Time",
                value=requested_start_dt.time(),
                key=f"allocator_start_time_{request_id}",
            )

            allocator_start_dt = datetime.combine(
                travel_date,
                allocator_start_time,
            )

            allocator_end_dt = (
                allocator_start_dt
                + timedelta(
                    minutes=duration_minutes
                )
            )

            st.info(
                f"**New Confirmed Time:** "
                f"{allocator_start_dt.strftime('%H:%M')} - "
                f"{allocator_end_dt.strftime('%H:%M')}"
            )

            if (
                calculated_end_dt.date()
                != travel_date
            ):

                st.error(
                    "The requested trip extends into the next day."
                )

                continue

            if requested_end:

                stored_end_dt = datetime.combine(
                    travel_date,
                    requested_end,
                )

                if (
                    stored_end_dt
                    != calculated_end_dt
                ):

                    st.warning(
                        "The stored end time does not match "
                        "the requested duration. "
                        "The calculated duration will be used."
                    )

            invalidate_data_cache()

            vehicles = (
                available_vehicles_for_interval(
                    travel_date,
                    allocator_start_time,
                    duration_minutes,
                )
            )

            if not vehicles:

                st.warning(
                    "No vehicles are currently available "
                    "for the requested time "
                    f"{requested_start_dt.strftime('%H:%M')} - "
                    f"{calculated_end_dt.strftime('%H:%M')}."
                )

                continue

            st.info(
                f"Employee requested: "
                f"**{requested_start_dt.strftime('%H:%M')} - "
                f"{calculated_end_dt.strftime('%H:%M')}**"
            )

            vehicle_labels = [
                (
                    f"{v['vehicle_number']} — "
                    f"{v['vehicle_type']} — "
                    f"Fixed Driver: "
                    f"{v['driver_name'] or v['driver_username']}"
                )
                for v in vehicles
            ]

            selected_label = st.selectbox(
                "Allocate Vehicle *",
                vehicle_labels,
                key=f"allocator_vehicle_{request_id}",
            )

            selected_vehicle = vehicles[
                vehicle_labels.index(
                    selected_label
                )
            ]

            selected_vehicle_number = (
                selected_vehicle[
                    "vehicle_number"
                ]
            )

            selected_driver = (
                vehicle_driver(
                    selected_vehicle_number
                )
                or {}
            )

            st.info(
                f"**Vehicle:** "
                f"{selected_vehicle_number}\n\n"
                f"**Fixed Driver:** "
                f"{selected_driver.get('driver_name', '') or selected_driver.get('driver_username', '')}\n\n"
                f"**Confirmed Time:** "
                f"{allocator_start_dt.strftime('%H:%M')} - "
                f"{allocator_end_dt.strftime('%H:%M')}"
            )

            remarks = st.text_input(
                "Allocation remarks",
                key=f"allocator_remarks_{request_id}",
            )

            if st.button(
                "Allocate Vehicle & Send to HR",
                type="primary",
                key=f"allocate_vehicle_{request_id}",
            ):

                read_sheet.clear()

                if not vehicle_is_available(
                    selected_vehicle_number,
                    travel_date,
                    allocator_start_dt,
                    allocator_end_dt,
                    exclude_request_id=request_id,
                ):

                    st.error(
                        "This vehicle has just been allocated "
                        "to another request. Please select another vehicle."
                    )

                    st.rerun()

                driver_info = (
                    vehicle_driver(
                        selected_vehicle_number
                    )
                    or {}
                )

                update_request(
                    request_id,
                    {
                        "status":
                            "Pending HR",

                        "start_time":
                            allocator_start_dt.strftime(
                                "%H:%M"
                            ),

                        "end_time":
                            allocator_end_dt.strftime(
                                "%H:%M"
                            ),

                        "vehicle_number":
                            selected_vehicle_number,

                        "driver_username":
                            driver_info.get(
                                "driver_username",
                                "",
                            ),

                        "driver_name":
                            driver_info.get(
                                "driver_name",
                                "",
                            ),
                    },
                )

                hr_email = get_hr_email()

                if hr_email:

                    email_sent = send_email(
                        subject=(
                            f"Vehicle Gate Pass Awaiting HR Approval - "
                            f"{request_id}"
                        ),

                        body=(
                            f"A vehicle has been allocated and the request "
                            f"is now awaiting HR approval.\n\n"

                            f"Request ID: {request_id}\n"
                            f"Employee: "
                            f"{row.get('requisitioner_name', '')}\n"
                            f"Department: "
                            f"{row.get('department', '')}\n"
                            f"Destination: "
                            f"{row.get('destination', '')}\n"
                            f"Purpose: "
                            f"{row.get('purpose', '')}\n\n"

                            f"Travel Date: "
                            f"{row.get('travel_date', '')}\n"
                            f"Confirmed Departure: "
                            f"{allocator_start_dt.strftime('%H:%M')}\n"
                            f"Confirmed Return: "
                            f"{allocator_end_dt.strftime('%H:%M')}\n\n"

                            f"Vehicle Number: "
                            f"{selected_vehicle_number}\n"
                            f"Vehicle Type: "
                            f"{selected_vehicle.get('vehicle_type', '')}\n"
                            f"Fixed Driver: "
                            f"{driver_info.get('driver_name', '')}\n"
                            f"Driver Username: "
                            f"{driver_info.get('driver_username', '')}\n\n"

                            f"Please log in to the Vehicle Gate Pass "
                            f"Management System and review the request."
                        ),

                        recipient=hr_email,
                    )

                    if not email_sent:

                        st.warning(
                            "Vehicle allocation was successful, but "
                            "the email to HR could not be sent."
                        )

                else:

                    st.warning(
                        "Vehicle allocation was successful, but no active "
                        "HR Manager email address was found."
                    )

                audit(
                    request_id,
                    username,
                    "Vehicle Allocator",
                    "Vehicle Allocated",
                    (
                        f"Vehicle {selected_vehicle_number}; "
                        f"Fixed driver "
                        f"{driver_info.get('driver_name', '')}; "
                        f"Time "
                        f"{allocator_start_dt.strftime('%H:%M')} - "
                        f"{allocator_end_dt.strftime('%H:%M')}; "
                        f"{remarks}"
                    ),
                )

                st.success(
                    "Vehicle allocated successfully "
                    "and request sent to HR."
                )

                st.rerun()

    # ========================================================
    # DELETE ANY VEHICLE REQUISITION
    # ========================================================

    st.divider()

    st.subheader(
        "🗑️ Delete Vehicle Requisition"
    )

    st.warning(
        "The Vehicle Allocator can permanently delete ANY vehicle "
        "requisition from the GatePasses Google Sheet, regardless "
        "of its current status. This physically deletes the entire "
        "row and cannot be undone."
    )

    all_requests = get_gatepasses()

    if all_requests.empty:

        st.info(
            "There are no vehicle requisitions available to delete."
        )

    else:

        for _, delete_row in all_requests.iterrows():

            delete_request_id = str(
                delete_row.get(
                    "request_id",
                    "",
                )
            ).strip()

            if not delete_request_id:
                continue

            delete_status = str(
                delete_row.get(
                    "status",
                    "",
                )
            ).strip() or "Unknown"

            with st.expander(
                f"🗑️ {delete_request_id} — "
                f"{delete_row.get('requisitioner_name', '')} — "
                f"{delete_row.get('travel_date', '')} — "
                f"Status: {delete_status}"
            ):

                col1, col2 = st.columns(2)

                with col1:

                    st.write(
                        f"**Requisitioner:** "
                        f"{delete_row.get('requisitioner_name', '')}"
                    )

                    st.write(
                        f"**Department:** "
                        f"{delete_row.get('department', '')}"
                    )

                    st.write(
                        f"**Destination:** "
                        f"{delete_row.get('destination', '')}"
                    )

                    st.write(
                        f"**Purpose:** "
                        f"{delete_row.get('purpose', '')}"
                    )

                with col2:

                    st.write(
                        f"**Travel Date:** "
                        f"{delete_row.get('travel_date', '')}"
                    )

                    st.write(
                        f"**Time:** "
                        f"{delete_row.get('start_time', '')} - "
                        f"{delete_row.get('end_time', '')}"
                    )

                    st.write(
                        f"**Vehicle:** "
                        f"{delete_row.get('vehicle_number', '') or 'Not allocated'}"
                    )

                    st.write(
                        f"**Current Status:** "
                        f"{delete_status}"
                    )

                st.error(
                    "⚠️ This will permanently delete the requisition row "
                    "from the GatePasses Google Sheet. "
                    "The action cannot be undone."
                )

                confirm_delete = st.checkbox(
                    "I understand that this requisition will be permanently deleted.",
                    key=f"confirm_delete_{delete_request_id}",
                )

                if st.button(
                    "🗑️ Permanently Delete Requisition",
                    type="secondary",
                    key=f"delete_request_{delete_request_id}",
                ):

                    if not confirm_delete:

                        st.error(
                            "Please confirm the deletion before proceeding."
                        )

                        continue

                    try:

                        audit(
                            delete_request_id,
                            username,
                            "Vehicle Allocator",
                            "Requisition Deleted",
                            (
                                "Entire GatePass row permanently deleted "
                                "by Vehicle Allocator. "
                                f"Previous status: {delete_status}. "
                                f"Vehicle: "
                                f"{delete_row.get('vehicle_number', '') or 'Not allocated'}."
                            ),
                        )

                        delete_request(
                            delete_request_id
                        )

                        st.success(
                            f"Requisition {delete_request_id} "
                            "was permanently deleted from "
                            "the GatePasses Google Sheet."
                        )

                        st.rerun()

                    except Exception as error:

                        st.error(
                            f"Requisition {delete_request_id} "
                            "could not be deleted."
                        )

                        st.exception(error)


# ============================================================
# HR
# ============================================================

def hr_portal():

    username = st.session_state.get(
        "username",
        "",
    )

    st.header(
        "👩‍💼 HR Manager"
    )

    dataframe = get_gatepasses()

    if dataframe.empty:

        st.info(
            "No vehicle requests found."
        )

        return

    pending = dataframe[
        dataframe["status"].astype(str)
        == "Pending HR"
    ]

    if pending.empty:

        st.success(
            "No pending HR approvals."
        )

    else:

        for _, row in pending.iterrows():

            request_id = str(
                row.get(
                    "request_id",
                    "",
                )
            )

            with st.expander(
                f"{request_id} — "
                f"{row.get('requisitioner_name', '')} — "
                f"{row.get('department', '')}"
            ):

                col1, col2 = st.columns(2)

                with col1:

                    st.write(
                        f"**Destination:** "
                        f"{row.get('destination', '')}"
                    )

                    st.write(
                        f"**Purpose:** "
                        f"{row.get('purpose', '')}"
                    )

                    st.write(
                        f"**Date:** "
                        f"{row.get('travel_date', '')}"
                    )

                    st.write(
                        f"**Requested/Allocated Time:** "
                        f"{row.get('start_time', '')} - "
                        f"{row.get('end_time', '')}"
                    )

                with col2:

                    st.write(
                        f"**Vehicle:** "
                        f"{row.get('vehicle_number', '')}"
                    )

                    st.write(
                        f"**Fixed Driver:** "
                        f"{row.get('driver_name', '')}"
                    )

                    st.success(
                        "Department Manager: Approved"
                    )

                    st.success(
                        "Vehicle Allocated"
                    )

                reason = st.text_input(
                    "HR remarks / rejection reason",
                    key=f"hr_reason_{request_id}",
                )

                col_a, col_b = st.columns(2)

                with col_a:

                    if st.button(
                        "HR Approve",
                        key=f"hr_approve_{request_id}",
                    ):

                        update_request(
                            request_id,
                            {
                                "status":
                                    "Pending Security",

                                "hr_decision":
                                    "Approved",

                                "hr_approved_by":
                                    username,

                                "hr_approved_at":
                                    now_str(),
                            },
                        )

                        security_email = (
                            get_security_email()
                        )

                        if security_email:

                            email_sent = send_email(
                                subject=(
                                    f"Vehicle Gate Pass Approved - "
                                    f"{request_id}"
                                ),

                                body=(
                                    f"A vehicle gate pass has been approved "
                                    f"by HR and is now awaiting Security action.\n\n"

                                    f"Request ID: {request_id}\n"
                                    f"Employee: "
                                    f"{row.get('requisitioner_name', '')}\n"
                                    f"Department: "
                                    f"{row.get('department', '')}\n"
                                    f"Destination: "
                                    f"{row.get('destination', '')}\n"
                                    f"Purpose: "
                                    f"{row.get('purpose', '')}\n\n"

                                    f"Travel Date: "
                                    f"{row.get('travel_date', '')}\n"
                                    f"Departure Time: "
                                    f"{row.get('start_time', '')}\n"
                                    f"Return Time: "
                                    f"{row.get('end_time', '')}\n\n"

                                    f"Vehicle Number: "
                                    f"{row.get('vehicle_number', '')}\n"
                                    f"Vehicle Type: "
                                    f"{row.get('vehicle_type', '')}\n"
                                    f"Fixed Driver: "
                                    f"{row.get('driver_name', '')}\n"
                                    f"Driver Username: "
                                    f"{row.get('driver_username', '')}\n\n"

                                    f"HR Approved By: {username}\n"
                                    f"HR Approved At: {now_str()}\n\n"

                                    "Please log in to the Vehicle Gate Pass "
                                    "Management System and verify/release "
                                    "the vehicle when appropriate."
                                ),

                                recipient=security_email,
                            )

                            if not email_sent:

                                st.warning(
                                    "HR approval was successful, but the "
                                    "email notification to Security could "
                                    "not be sent."
                                )

                        else:

                            st.warning(
                                "HR approval was successful, but no active "
                                "Security user email address was found "
                                "in the Users sheet."
                            )

                        audit(
                            request_id,
                            username,
                            "HR Manager",
                            "HR Approved",
                            reason,
                        )

                        st.success(
                            "Request approved by HR "
                            "and sent to Security."
                        )

                        st.rerun()

                with col_b:

                    if st.button(
                        "HR Reject",
                        key=f"hr_reject_{request_id}",
                    ):

                        update_request(
                            request_id,
                            {
                                "status":
                                    "Rejected by HR",

                                "hr_decision":
                                    "Rejected",

                                "hr_approved_by":
                                    username,

                                "hr_approved_at":
                                    now_str(),

                                "rejection_reason":
                                    reason,
                            },
                        )

                        audit(
                            request_id,
                            username,
                            "HR Manager",
                            "HR Rejected",
                            reason,
                        )

                        st.warning(
                            "Request rejected."
                        )

                        st.rerun()

    st.divider()

    st.subheader(
        "Recent Vehicle Requests"
    )

    st.dataframe(
        dataframe.tail(30),
        use_container_width=True,
    )


# ============================================================
# SECURITY
# ============================================================

def security_portal():

    username = st.session_state.get(
        "username",
        "",
    )

    st.header(
        "🛡️ Security"
    )

    dataframe = get_gatepasses()

    if dataframe.empty:

        st.info(
            "No vehicle requests found."
        )

        return

    st.subheader(
        "Approved Requests Awaiting Vehicle Release"
    )

    pending_release = dataframe[
        dataframe["status"].astype(str)
        == "Pending Security"
    ]

    if pending_release.empty:

        st.info(
            "No approved requests are awaiting release."
        )

    else:

        for _, row in pending_release.iterrows():

            request_id = str(
                row.get(
                    "request_id",
                    "",
                )
            )

            with st.expander(
                f"{request_id} — "
                f"{row.get('requisitioner_name', '')} — "
                f"{row.get('vehicle_number', '')}"
            ):

                st.write(
                    f"**Employee:** "
                    f"{row.get('requisitioner_name', '')}"
                )

                st.write(
                    f"**Department:** "
                    f"{row.get('department', '')}"
                )

                st.write(
                    f"**Destination:** "
                    f"{row.get('destination', '')}"
                )

                st.write(
                    f"**Purpose:** "
                    f"{row.get('purpose', '')}"
                )

                st.write(
                    f"**Date:** "
                    f"{row.get('travel_date', '')}"
                )

                st.write(
                    f"**Time:** "
                    f"{row.get('start_time', '')} - "
                    f"{row.get('end_time', '')}"
                )

                st.write(
                    f"**Vehicle:** "
                    f"{row.get('vehicle_number', '')}"
                )

                st.write(
                    f"**Fixed Driver:** "
                    f"{row.get('driver_name', '')}"
                )

                st.success(
                    "Department Manager: Approved"
                )

                st.success(
                    "Vehicle Allocated"
                )

                st.success(
                    "HR: Approved"
                )

                st.info(
                    "Security does not assign the vehicle or driver. "
                    "Both are already defined by the approved request."
                )

                if st.button(
                    "Verify & Release Vehicle",
                    key=f"security_release_{request_id}",
                ):

                    update_request(
                        request_id,
                        {
                            "status":
                                "Vehicle Released",

                            "security_released_by":
                                username,

                            "security_released_at":
                                now_str(),
                        },
                    )

                    audit(
                        request_id,
                        username,
                        "Security",
                        "Vehicle Released",
                        (
                            f"Vehicle "
                            f"{row.get('vehicle_number', '')}; "
                            f"fixed driver "
                            f"{row.get('driver_name', '')}"
                        ),
                    )

                    st.success(
                        "Vehicle released. "
                        "The assigned driver can now start the trip."
                    )

                    st.rerun()

    st.divider()

    st.subheader(
        "Starting Mileage Awaiting Verification"
    )

    pending_start_mileage = dataframe[
        dataframe["status"].astype(str)
        == "Pending Security Start Mileage Verification"
    ]

    if pending_start_mileage.empty:

        st.info(
            "No starting mileage is awaiting verification."
        )

    else:

        for _, row in pending_start_mileage.iterrows():

            request_id = str(
                row.get(
                    "request_id",
                    "",
                )
            )

            with st.expander(
                f"{request_id} — "
                f"{row.get('vehicle_number', '')} — "
                f"{row.get('driver_name', '')}"
            ):

                st.write(
                    f"**Vehicle:** "
                    f"{row.get('vehicle_number', '')}"
                )

                st.write(
                    f"**Driver:** "
                    f"{row.get('driver_name', '')}"
                )

                st.write(
                    f"**Travel Date:** "
                    f"{row.get('travel_date', '')}"
                )

                st.write(
                    f"**Starting Mileage entered by Driver:** "
                    f"{row.get('start_mileage', '')} km"
                )

                show_reading(row, "start")

                mileage_remarks = st.text_input(
                    "Starting mileage verification remarks",
                    key=f"start_mileage_remarks_{request_id}",
                )

                if st.button(
                    "Verify Starting Mileage & Allow Trip",
                    key=f"verify_start_mileage_{request_id}",
                ):

                    update_request(
                        request_id,
                        {
                            "status":
                                "Trip In Progress",
                        },
                    )

                    audit(
                        request_id,
                        username,
                        "Security",
                        "Starting Mileage Verified",
                        (
                            f"Starting mileage: "
                            f"{row.get('start_mileage', '')} km. "
                            f"{mileage_remarks}"
                        ),
                    )

                    st.success(
                        "Starting mileage verified. "
                        "Driver can now start the trip."
                    )

                    st.rerun()

    st.divider()

    st.subheader(
        "Trips Awaiting Final Security Verification"
    )

    completed_by_driver = dataframe[
        dataframe["status"].astype(str)
        == "Pending Security Verification"
    ]

    if completed_by_driver.empty:

        st.info(
            "No trips are awaiting final verification."
        )

    else:

        for _, row in completed_by_driver.iterrows():

            request_id = str(
                row.get(
                    "request_id",
                    "",
                )
            )

            with st.expander(
                f"{request_id} — "
                f"{row.get('vehicle_number', '')} — "
                f"{row.get('driver_name', '')}"
            ):

                st.write(
                    f"**Vehicle:** "
                    f"{row.get('vehicle_number', '')}"
                )

                st.write(
                    f"**Fixed Driver:** "
                    f"{row.get('driver_name', '')}"
                )

                st.write(
                    f"**Start Mileage:** "
                    f"{row.get('start_mileage', '')} km"
                )

                st.write(
                    f"**End Mileage:** "
                    f"{row.get('end_mileage', '')} km"
                )

                st.write(
                    f"**Distance:** "
                    f"{row.get('distance_km', '')} km"
                )

                show_reading(row, "start")
                show_reading(row, "end")

                remarks = st.text_input(
                    "Verification remarks",
                    key=f"security_verify_reason_{request_id}",
                )

                if st.button(
                    "Verify & Close Trip",
                    key=f"security_verify_{request_id}",
                ):

                    update_request(
                        request_id,
                        {
                            "status":
                                "Completed",

                            "security_verified_by":
                                username,

                            "security_verified_at":
                                now_str(),
                        },
                    )

                    audit(
                        request_id,
                        username,
                        "Security",
                        "Trip Verified and Closed",
                        remarks,
                    )

                    st.success(
                        "Trip verified and closed."
                    )

                    st.rerun()


# ============================================================
# DRIVER
# ============================================================

def select_photo(request_id, stage):
    key = f"odometer_{request_id}_{stage}"
    label = "Starting" if stage == "start" else "Ending"
    method = st.radio(f"{label} odometer photo (required)", ["Upload photo", "Take photo"],
                      horizontal=True, key=key)
    if method == "Take photo":
        return st.camera_input(f"Take the {label.lower()} odometer photo", key=key + "_camera")
    return st.file_uploader(f"Choose the {label.lower()} odometer photo",
                            type=["jpg", "jpeg", "png"], key=key + "_file")


def photo_setting(name):
    """Resolve one named setting without exposing any credential values."""
    def matches(mapping):
        return [v.strip() for k, v in mapping.items()
                if isinstance(v, str) and str(k).strip().casefold() == name and v.strip()]

    secrets = st.secrets.to_dict()
    values = matches(secrets)
    if not values:
        sections = [v for v in secrets.values() if isinstance(v, Mapping)]
        while sections:
            section = sections.pop()
            values.extend(matches(section))
            sections.extend(v for v in section.values() if isinstance(v, Mapping))
    if not values:
        values = matches(os.environ)
    if len(set(values)) > 1:
        raise ValueError(f"Conflicting entries for {name}. Keep one value in Streamlit Secrets.")
    return values[0] if values else ""


def photo_configuration_status():
    with st.expander("Photo upload settings"):
        for name in ("odometer_script_url", "odometer_upload_key", "odometer_folder_id"):
            try:
                status = "Found" if photo_setting(name) else "Missing or blank"
            except ValueError:
                status = "Conflicting entries"
            st.text(f"{name}: {status}")
        st.caption("Apps Script uploads use the URL and upload key. "
                   "The folder ID for that mode belongs in Apps Script properties.")


def photo_update(row, stage, mileage, photo):
    if photo is None or not photo.getvalue():
        raise ValueError(f"Add the {stage} odometer photo before submitting.")
    travel_date = parse_date(row["travel_date"])
    folders = [str(row["driver_name"] or row["driver_username"]),
               travel_date.isoformat() if travel_date else str(row["travel_date"]),
               str(row["requisitioner_name"])]
    data = prepare_photo(photo.getvalue())
    url = photo_setting("odometer_script_url")
    if url:
        key = photo_setting("odometer_upload_key")
        if len(key) < 32 or not re.fullmatch(r"https://script\.google\.com/macros/s/[\w-]+/exec", url):
            raise ValueError("Check odometer_script_url and odometer_upload_key in Streamlit Secrets.")
        response = requests.post(url, timeout=(10, 90), json={
            "key": key, "driver": folders[0], "date": folders[1], "requisitioner": folders[2],
            "requestId": str(row["request_id"]), "stage": stage, "mileage": float(mileage),
            "photo": base64.b64encode(data).decode("ascii"),
        })
        response.raise_for_status()
        try:
            result = response.json()
        except ValueError:
            raise ValueError("Check the Apps Script deployment URL and access setting.") from None
        if not result.get("fileId"):
            raise ValueError(result.get("error", "Google Apps Script did not return a photo ID."))
        file_id = result["fileId"]
    else:
        root = photo_setting("odometer_folder_id")
        if not root:
            raise ValueError("This running app found neither an Apps Script URL nor a Drive folder ID. Check Administration → Photo upload settings.")
        file_id = store_photo(drive_files(get_credentials()), root, folders,
                              row["request_id"], stage, mileage, data)
    if not isinstance(file_id, str) or not file_id.strip():
        raise ValueError("Drive did not confirm the upload. Please retry.")
    return {stage + "_photo_id": file_id.strip()}


def show_reading(row, stage):
    mileage = row.get(stage + "_mileage", "")
    if str(mileage).strip():
        st.write(f"{stage.title()} odometer: {mileage} km")
    file_id = row.get(stage + "_photo_id", "")
    if file_id and st.checkbox(f"View {stage} photo", key=f"view_{row['request_id']}_{stage}"):
        try:
            data = drive_files(get_credentials()).get_media(
                fileId=str(file_id), supportsAllDrives=True).execute()
            st.image(data, caption=f"{stage.title()} odometer · {row['request_id']}")
        except Exception:
            st.error("Could not load the photo. Check the shared drive connection and folder access.")


def odometer_history(records, allow_missing_end_upload=False):
    records = records[records["start_mileage"].astype(str).str.strip() != ""]
    if records.empty:
        return
    st.subheader("Odometer history")
    for column, label in [("driver_name", "Driver"), ("travel_date", "Travel date"),
                          ("requisitioner_name", "Requisitioner")]:
        options = sorted(records[column].unique(), key=str, reverse=column == "travel_date")
        value = st.selectbox(label, options, key="history_" + column)
        records = records[records[column] == value]
    for _, trip in records.iterrows():
        with st.expander(f"{trip['request_id']} · {trip['vehicle_number']}"):
            show_reading(trip, "start")
            show_reading(trip, "end")
            if (allow_missing_end_upload and trip["status"] in ("Pending Security Verification", "Completed")
                    and str(trip.get("end_mileage", "")).strip() and not trip.get("end_photo_id", "")):
                st.info("This trip has an ending mileage reading but no ending photo.")
                photo = select_photo(trip["request_id"], "end")
                if st.button("Save missing ending photo", disabled=photo is None,
                             key=f"repair_end_{trip['request_id']}"):
                    try:
                        with st.spinner("Saving ending photo to Google Drive…"):
                            attachment = photo_update(trip, "end", float(trip["end_mileage"]), photo)
                            update_request(trip["request_id"], attachment)
                    except ValueError as exc:
                        st.error(str(exc))
                    except Exception:
                        st.error("Could not finish saving the ending photo. Retry with the same photo.")
                    else:
                        st.rerun()



def driver_portal():

    username = st.session_state.get(
        "username",
        "",
    )

    user = st.session_state.get(
        "user",
        {},
    )

    st.header(
        "🚐 Driver Portal"
    )

    st.caption(
        f"Driver: "
        f"{user.get('driver_name', username)}"
    )

    dataframe = get_gatepasses()

    if dataframe.empty:

        st.info(
            "No assigned trips."
        )

        return

    odometer_history(dataframe[dataframe["driver_username"].astype(str).str.strip() == username],
                     allow_missing_end_upload=True)

    assigned = dataframe[
        (
            dataframe[
                "driver_username"
            ]
            .astype(str)
            .str.strip()
            == username
        )
        &
        dataframe[
            "status"
        ]
        .astype(str)
        .isin(
            [
                "Vehicle Released",
                "Pending Security Start Mileage Verification",
                "Trip In Progress",
                "Pending Security Verification",
            ]
        )
    ]

    if assigned.empty:

        st.success(
            "No active assigned trips."
        )

        return

    for _, row in assigned.iterrows():

        request_id = str(
            row.get(
                "request_id",
                "",
            )
        )

        status = str(
            row.get(
                "status",
                "",
            )
        )

        with st.expander(
            f"{request_id} — "
            f"{row.get('vehicle_number', '')} — "
            f"{row.get('travel_date', '')}"
        ):

            st.write(
                f"**Vehicle:** "
                f"{row.get('vehicle_number', '')}"
            )

            st.write(
                f"**Destination:** "
                f"{row.get('destination', '')}"
            )

            st.write(
                f"**Purpose:** "
                f"{row.get('purpose', '')}"
            )

            st.write(
                f"**Departure:** "
                f"{row.get('start_time', '')}"
            )

            st.write(
                f"**Return:** "
                f"{row.get('end_time', '')}"
            )

            st.write(
                f"**Status:** "
                f"{status}"
            )

            if status == "Vehicle Released":

                start_mileage = st.number_input(
                    "Starting mileage (km)",
                    min_value=0.0,
                    step=1.0,
                    key=f"start_mileage_{request_id}",
                )

                photo = select_photo(request_id, "start")

                if st.button(
                    "Save starting mileage and photo",
                    disabled=photo is None,
                    key=f"start_trip_{request_id}",
                ):

                    if start_mileage <= 0:

                        st.error(
                            "Please enter the starting mileage."
                        )

                    else:

                        try:
                            with st.spinner("Saving odometer photo to Google Drive…"):
                                attachment = photo_update(row, "start", start_mileage, photo)
                        except ValueError as exc:
                            st.error(str(exc))
                            continue
                        except Exception:
                            st.error("Photo upload failed. Check the shared drive connection and try again.")
                            continue

                        update_request(
                            request_id,
                            {
                                **attachment,
                                "status":
                                    "Pending Security Start Mileage Verification",

                                "start_mileage":
                                    start_mileage,

                                "driver_started_at":
                                    now_str(),
                            },
                        )

                        audit(
                            request_id,
                            username,
                            "Driver",
                            "Trip Started",
                            (
                                f"Start mileage: "
                                f"{start_mileage} km"
                            ),
                        )

                        st.success(
                            "Trip started."
                        )

                        st.rerun()

            elif status == "Pending Security Start Mileage Verification":

                st.warning(
                    "Starting mileage has been submitted and is waiting "
                    "for Security verification."
                )

                st.write(
                    f"Starting mileage: "
                    f"{row.get('start_mileage', '')} km"
                )

            elif status == "Trip In Progress":

                try:

                    start_value = float(
                        row.get(
                            "start_mileage",
                            0,
                        )
                    )

                except (
                    ValueError,
                    TypeError,
                ):

                    start_value = 0.0

                st.info(
                    f"Recorded starting mileage: "
                    f"{start_value:g} km"
                )

                end_mileage = st.number_input(
                    "Ending mileage (km)",
                    min_value=start_value,
                    step=1.0,
                    key=f"end_mileage_{request_id}",
                )

                photo = select_photo(request_id, "end")

                if st.button(
                    "Save ending photo and complete trip",
                    disabled=photo is None,
                    key=f"complete_trip_{request_id}",
                ):

                    if end_mileage < start_value:

                        st.error(
                            "Ending mileage cannot be less "
                            "than starting mileage."
                        )

                    else:

                        distance = (
                            end_mileage
                            - start_value
                        )

                        try:
                            with st.spinner("Saving odometer photo to Google Drive…"):
                                attachment = photo_update(row, "end", end_mileage, photo)
                        except ValueError as exc:
                            st.error(str(exc))
                            continue
                        except Exception:
                            st.error("Photo upload failed. Check the shared drive connection and try again.")
                            continue

                        update_request(
                            request_id,
                            {
                                **attachment,
                                "status":
                                    "Pending Security Verification",

                                "end_mileage":
                                    end_mileage,

                                "distance_km":
                                    distance,

                                "driver_completed_at":
                                    now_str(),
                            },
                        )

                        audit(
                            request_id,
                            username,
                            "Driver",
                            "Trip Completed",
                            (
                                f"End mileage: "
                                f"{end_mileage} km; "
                                f"Distance: "
                                f"{distance:g} km"
                            ),
                        )

                        st.success(
                            "Trip completed and sent to Security "
                            "for verification."
                        )

                        st.rerun()

            else:

                st.success(
                    "Trip completed by driver and is waiting "
                    "for Security verification."
                )

                st.write(
                    f"Start mileage: "
                    f"{row.get('start_mileage', '')} km"
                )

                st.write(
                    f"End mileage: "
                    f"{row.get('end_mileage', '')} km"
                )

                st.write(
                    f"Distance: "
                    f"{row.get('distance_km', '')} km"
                )


# ============================================================
# ADMINISTRATION
# ============================================================

def admin_portal():

    st.header(
        "⚙️ Administration"
    )

    photo_configuration_status()

    dataframe = get_gatepasses()

    if dataframe.empty:

        st.info(
            "No vehicle gate-pass records yet."
        )

        return

    odometer_history(dataframe)

    st.metric(
        "Total Requests",
        len(dataframe),
    )

    col1, col2, col3, col4 = st.columns(4)

    with col1:

        st.metric(
            "Pending Manager",
            int(
                (
                    dataframe["status"]
                    == "Pending Department Manager"
                ).sum()
            ),
        )

    with col2:

        st.metric(
            "Pending Vehicle Allocation",
            int(
                (
                    dataframe["status"]
                    == "Pending Vehicle Allocation"
                ).sum()
            ),
        )

    with col3:

        st.metric(
            "Pending HR",
            int(
                (
                    dataframe["status"]
                    == "Pending HR"
                ).sum()
            ),
        )

    with col4:

        st.metric(
            "Completed",
            int(
                (
                    dataframe["status"]
                    == "Completed"
                ).sum()
            ),
        )

    st.subheader(
        "Gate Pass History Download"
    )

    travel_dates = sorted(
        [
            parsed_date
            for parsed_date in (
                parse_date(value)
                for value in dataframe[
                    "travel_date"
                ].tolist()
            )
            if parsed_date is not None
        ]
    )

    if travel_dates:

        selected_history_date = st.date_input(
            "Travel Date *",
            value=travel_dates[-1],
            key="admin_history_travel_date",
        )

        selected_records = dataframe[
            dataframe["travel_date"].apply(
                parse_date
            )
            == selected_history_date
        ].copy()

        st.write(
            f"Records for Travel Date "
            f"**{selected_history_date.isoformat()}**: "
            f"**{len(selected_records)}**"
        )

        if selected_records.empty:

            st.info(
                "No GatePass records found "
                "for the selected Travel Date."
            )

        else:

            st.dataframe(
                selected_records,
                use_container_width=True,
                hide_index=True,
            )

            excel_buffer = (
                pd.io.common.BytesIO()
            )

            with pd.ExcelWriter(
                excel_buffer,
                engine="openpyxl",
            ) as writer:

                selected_records.to_excel(
                    writer,
                    index=False,
                    sheet_name="GatePasses",
                )

            excel_buffer.seek(0)

            st.download_button(
                label=(
                    "📥 Download Gate Pass History "
                    "as Excel"
                ),

                data=excel_buffer.getvalue(),

                file_name=(
                    f"GatePass_History_"
                    f"{selected_history_date.isoformat()}.xlsx"
                ),

                mime=(
                    "application/vnd.openxmlformats-officedocument."
                    "spreadsheetml.sheet"
                ),

                use_container_width=True,
            )

    st.divider()

    st.subheader(
        "All Gate Pass Records"
    )

    st.dataframe(
        dataframe,
        use_container_width=True,
        height=500,
    )

    st.subheader(
        "Vehicle Master"
    )

    st.dataframe(
        get_vehicles(),
        use_container_width=True,
    )

    st.subheader(
        "Driver Master"
    )

    drivers_view = get_drivers().copy()

    if "password" in drivers_view.columns:

        drivers_view = drivers_view.drop(
            columns=["password"]
        )

    st.dataframe(
        drivers_view,
        use_container_width=True,
    )

    st.subheader(
        "Department Managers"
    )

    departments_view = (
        get_departments().copy()
    )

    if (
        "manager_password"
        in departments_view.columns
    ):

        departments_view = (
            departments_view.drop(
                columns=["manager_password"]
            )
        )

    st.dataframe(
        departments_view,
        use_container_width=True,
    )

    st.subheader(
        "System Users"
    )

    users_view = get_users().copy()

    if "password" in users_view.columns:

        users_view = users_view.drop(
            columns=["password"]
        )

    st.dataframe(
        users_view,
        use_container_width=True,
    )


# ============================================================
# MAIN
# ============================================================

def main():
    mobile_css = (ASSETS / "mobile.css").read_text(encoding="utf-8")
    st.markdown(f"<style>{mobile_css}</style>", unsafe_allow_html=True)
    if LOGO:
        st.image(str(LOGO), width=260)

    st.title(
        "🚐 Vehicle Gate Pass Management System"
    )

    st.caption(
        "Digital vehicle requisition, multi-level approval, "
        "employee-requested vehicle time, vehicle allocation, "
        "fixed vehicle-driver assignment, mileage recording "
        "and security verification."
    )

    if st.session_state.get(
        "logged_in"
    ):

        role = st.session_state.get(
            "role",
            "",
        )

        with st.sidebar:

            st.success(
                f"Logged in: "
                f"{st.session_state.get('username', '')}"
            )

            st.write(
                f"Role: **{role}**"
            )

            if st.button(
                "🔄 Refresh Google Sheet Data",
                use_container_width=True,
            ):

                invalidate_data_cache()

                st.success(
                    "Google Sheet cache refreshed."
                )

                st.rerun()

            if st.button(
                "Logout",
                use_container_width=True,
            ):

                logout()

        if role == "Employee / Requisitioner":

            employee_portal()

        elif role == "Department Manager":

            manager_portal()

        elif role == "Vehicle Allocator":

            vehicle_allocator_portal()

        elif role == "HR Manager":

            hr_portal()

        elif role == "Security":

            security_portal()

        elif role == "Driver":

            driver_portal()

        elif role == "Administration":

            admin_portal()

        else:

            st.error(
                "Unknown role."
            )

        return

    role = st.radio(
        "Select Portal",
        ROLES,
        index=0,
    )

    if role == "Employee / Requisitioner":

        employee_portal()

    else:

        login_portal(role)


if __name__ == "__main__":
    main()
