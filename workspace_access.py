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
    config = st.secrets.get("employee_auth", {})
    url = str(config.get("url", "")).rstrip("/")
    key = str(config.get("publishable_key", ""))
    if not re.fullmatch(r"https://[a-z0-9-]+\.supabase\.co", url) or not key.startswith("sb_publishable_"):
        st.info(tr("Employee sign-in needs setup. Ask the app owner to complete EMPLOYEE-SETUP.md."))
        st.stop()
    event = shell(url=url, apiKey=key, key="workspace_shell", default=None)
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
