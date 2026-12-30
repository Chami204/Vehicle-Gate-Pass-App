import streamlit as st

SI = {'Requisitioner':'වාහන ඉල්ලුම්කරු','Check Gate Pass Status':'ගේට් පාස් තත්ත්වය පරීක්ෂා කිරීම','Department Manager':'දෙපාර්තමේන්තු කළමනාකරු','Vehicle Allocator':'වාහන වෙන් කරන්නා','HR Manager':'මානව සම්පත් කළමනාකරු','Security':'ආරක්ෂක අංශය','Driver':'රියදුරු','Administration':'පරිපාලනය','Employee':'සේවකයා','📝 Submit a New Vehicle Request':'📝 නව වාහන ඉල්ලීමක් ඉදිරිපත් කරන්න','🔎 Check Gate Pass Status':'🔎 ගේට් පාස් තත්ත්වය පරීක්ෂා කිරීම','Driver Login':'රියදුරු පිවිසුම','Username':'පරිශීලක නාමය','Password':'මුරපදය','Login':'පිවිසෙන්න','Sign out':'පිටවන්න','Change password':'මුරපදය වෙනස් කරන්න','Current password':'වත්මන් මුරපදය','New password':'නව මුරපදය','Confirm new password':'නව මුරපදය තහවුරු කරන්න','User & Role Management':'පරිශීලක සහ භූමිකා කළමනාකරණය','Employee email':'සේවක විද්‍යුත් තැපෑල','Role':'භූමිකාව','Active':'සක්‍රිය','Save employee access':'සේවක ප්‍රවේශය සුරකින්න','Driver name':'රියදුරු නම','Driver username':'රියදුරු පරිශීලක නාමය','Save driver account':'රියදුරු ගිණුම සුරකින්න','Request ID':'ඉල්ලීම් අංකය','🔎 Check Status':'🔎 තත්ත්වය පරීක්ෂා කරන්න'}
def tr(text):
    return SI.get(text,text) if st.session_state.get('language')=='සිංහල' else text

SI.update({
    "Departments":"දෙපාර්තමේන්තු",
    "Plants":"කර්මාන්තශාලා",
    "Vehicle management":"වාහන කළමනාකරණය",
    "Driver availability":"රියදුරු ලබාගත හැකි බව",
    "Weekly reports":"සතිපතා වාර්තා",
    "Dashboard":"පාලක පුවරුව",
    "Department":"දෙපාර්තමේන්තුව",
    "Travel date":"ගමන් දිනය",
    "Administrator":"පරිපාලක",
    "Invalid username or password.":"පරිශීලක නාමය හෝ මුරපදය වැරදියි."
})
