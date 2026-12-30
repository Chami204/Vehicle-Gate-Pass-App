# Alumex Vehicle Gate Pass

## Update an existing installation

1. Back up the current repository and settings. Copy the contents of this folder into the repository root, including .streamlit/config.toml. Use app.py as the Streamlit entry point. Keep the existing Streamlit URL for the Android WebView. Python 3.12 is recommended.
2. Keep your existing Streamlit Cloud Secrets. Merge any missing fields from secrets.toml.example. Use a single [employee_auth] section with url, publishable_key and service_role_key from the same Supabase project. Use the server service_role JWT only in Streamlit Secrets. Never commit actual credentials. Preserve Gmail settings (gmail_sender and gmail_password), Google service account, Google Sheet and odometer settings. Root settings go before TOML section headers.
3. Verify the existing Supabase tables authorized_roles and driver_accounts. If setup is incomplete, review and run role-security.sql in Supabase SQL Editor. This transaction expects employee roles only in authorized_roles. Resolve any old Driver rows before migrating. It keeps existing administrator assignments. For a new installation, insert the verified administrator's lowercase work email with role Administrator and is_active true in authorized_roles. Enable email OTP with a code template and the employee-auth.sql Before User Created hook for a dedicated project.
4. Keep the Google spreadsheet and Drive photo setup. Share the spreadsheet with the service account. Match Department Manager email to the Departments email column, and Supabase driver usernames to Drivers and Vehicles. The Users sheet still supplies notification addresses. Creating a login does not assign a vehicle.
5. Reboot Streamlit. Check the employee code, role menus, driver temporary password change, logout, request approval and photo uploads with test accounts before production. Use the deployment logs to diagnose errors. Check the browser URL separately from the Android app. Never share keys or OTPs in logs.

For local use, install requirements with python -m pip install -r requirements.txt, put secrets in .streamlit/secrets.toml and run python -m streamlit run app.py.

The Android source and store materials are included separately. Review the store text before publishing. The app uses the existing portal URL in Alumex-Mobile/portal.js. Some workflow text remains English in Sinhala mode. The workbook is not used at runtime. Keep a private backup of the original workbook.
