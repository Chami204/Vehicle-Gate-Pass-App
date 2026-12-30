from language_ui import tr
"""Verify the hosted identity before dispatching any Streamlit workflow."""
import base64
import json
import re
import time
from pathlib import Path

import requests
import streamlit as st
import streamlit.components.v1 as components

shell = components.declare_component("alumex_workspace", path=str(Path(__file__).with_name("workspace_ui")))
EMPLOYEE = "Employee / Requisitioner"
GROUPS = {
    "approvals": ("Department Manager", "Vehicle Allocator", "HR Manager"),
    "operations": ("Security", "Driver", "Administration"),
}


def company_email(value):
    address = str(value).strip().lower()
    local, separator, domain = address.partition("@")
    if (separator and domain == "alumexgroup.com" and len(local) <= 64
            and re.fullmatch(r"[a-z0-9_][a-z0-9_+.'-]*", local)
            and not local.endswith(".") and ".." not in local):
        return address
    return ""


def clear_workflow():
    for key in list(st.session_state):
        if key not in {"workspace_shell", "_verified", "_dispatch", "language", "login_kind"}:
            del st.session_state[key]


def verified_email(url, key, token):
    now = time.time()
    cached = st.session_state.get("_verified")
    if cached and cached[0] == token and cached[2] > now:
        return cached[1]
    try:
        response = requests.get(url + "/auth/v1/user", headers={
            "apikey": key, "Authorization": "Bearer " + token}, timeout=8)
        if response.status_code in (401, 403):
            return ""
        response.raise_for_status()
        user = response.json()
        email = company_email(user.get("email", "")) if user.get("email_confirmed_at") else ""
        payload = token.split(".")[1]
        expiry = float(json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))["exp"])
        if not email or expiry <= now:
            return ""
        st.session_state["_verified"] = (token, email, min(now + 60, expiry))
        return email
    except (requests.RequestException, ValueError, KeyError, IndexError, TypeError):
        st.error(tr("Account verification is temporarily unavailable. Please try again."))
        return ""


def workspace_route():
    try:
        config = st.secrets.get("employee_auth", {})
    except FileNotFoundError:
        config = {}
    url = str(config.get("url", "")).rstrip("/")
    key = str(config.get("publishable_key", "")).strip()
    if not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", url) or not key.startswith("sb_publishable_") or not config.get("service_role_key"):
        st.info(tr("Check Streamlit Secrets. The [employee_auth] section needs url, publishable_key (sb_publishable_…) and service_role_key. See README.md."))
        st.stop()
    event = shell(url=url, apiKey=key, driverActive=bool(st.session_state.get("_driver_session")), key="workspace_shell", default=None)
    if isinstance(event, dict):
        st.session_state["language"] = "සිංහල" if event.get("language") == "si" else "English"
        if event.get("kind") == "driver":
            from role_access import driver_record, matches

            if event.get("attempt") and event["attempt"] != st.session_state.get("_driver_attempt"):
                clear_workflow()
                st.session_state["_driver_attempt"] = event["attempt"]
                st.session_state.pop("_verified", None)
                st.session_state.pop("_dispatch", None)
                time.sleep(1)
                username = str(event.get("username", "")).strip().lower()
                password = str(event.get("password", ""))
                row = driver_record(username) if re.fullmatch(r"[a-z0-9_.-]{1,64}", username) and len(password) <= 1024 else None
                if row and matches(password, row["password_hash"]):
                    st.session_state["_driver_session"] = (username, row["password_hash"])
                    st.rerun()
                st.error(tr("Invalid username or password."))
            if st.session_state.get("_driver_session"):
                return "driver_login", "Driver"
            st.stop()
        st.session_state.pop("_driver_session", None)
        st.session_state.pop("_driver_attempt", None)
    if not isinstance(event, dict) or not event.get("token"):
        clear_workflow()
        st.session_state.pop("_verified", None)
        st.session_state.pop("_dispatch", None)
        st.stop()
    email = verified_email(url, key, str(event["token"]))
    if not email:
        clear_workflow()
        st.session_state.pop("_dispatch", None)
        st.session_state.pop("_verified", None)
        st.warning(tr("Please return to the dashboard and sign in again if verification keeps failing."))
        st.stop()
    from role_access import employee_role
    authorized = employee_role(email)
    if event.get("requestedRole") and event["requestedRole"] != authorized:
        st.error(tr("Your selected registration role is not authorized. Sign out and sign in with your assigned role.")); st.stop()
    if not authorized:
        st.error(tr("Account disabled.")); st.stop()
    st.session_state["_employee_identity"] = email
    route = event.get("route")
    role = event.get("role", "")
    tracking = str(event.get("tracking", ""))[:100].strip().upper()
    selection = (email, route, role, tracking, event.get("visit"))
    if selection != st.session_state.get("_dispatch"):
        clear_workflow()
        st.session_state["_dispatch"] = selection
        if route == "status" and tracking:
            st.session_state["requisitioner_status_request_id"] = tracking
            st.session_state["_lookup_once"] = True
    st.session_state["_employee_identity"] = email
    allowed = {"Requisitioner": [], "Department Manager": ["Department Manager"], "Vehicle Allocator": ["Vehicle Allocator"], "HR Manager": ["HR Manager"], "Security": ["Security"], "Administrator": ["Department Manager", "Vehicle Allocator", "HR Manager", "Security", "Driver", "Administration"]}[authorized]
    if route == "home":
        choices = (["Requisitioner", "Check Gate Pass Status"] if authorized != "Security" else []) + allowed
        selected = st.radio("Dashboard / උපකරණ පුවරුව", choices, key="dashboard_choice", format_func=tr)
        previous = st.session_state.get("_selected_section")
        if previous != selected:
            for k in list(st.session_state):
                if k not in {"workspace_shell", "_verified", "_dispatch", "language", "login_kind", "dashboard_choice", "_employee_identity"}:
                    del st.session_state[k]
            st.session_state["_selected_section"] = selected
        if selected == "Requisitioner": route = "request"
        elif selected == "Check Gate Pass Status": route = "status"
        else: role = selected; route = "approvals" if role in GROUPS["approvals"] else "operations"
    if route in ("request", "status") and authorized != "Security":
        st.session_state.update(logged_in=True, role=EMPLOYEE, username=email, requisitioner_email=email)
        return route, EMPLOYEE
    if route in GROUPS and role in GROUPS[route] and role in allowed:
        st.session_state.update(logged_in=True, role=role, username=email, user={})
        return route, role
    st.stop()
