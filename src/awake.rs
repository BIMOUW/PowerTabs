//! Mencegah Windows tidur sendiri selama AI agent bekerja. Layar tetap boleh mati.
//! Permintaannya terlihat di `powercfg /requests` dan dilepas Windows kalau PowerTabs berhenti.
use crate::{err, Res};
use std::sync::Mutex;
use windows::{
    core::{Owned, HSTRING, PWSTR},
    Win32::{
        Foundation::HANDLE,
        System::{
            Power::{PowerCreateRequest, PowerRequestSystemRequired, PowerSetRequest},
            Threading::{POWER_REQUEST_CONTEXT_SIMPLE_STRING, REASON_CONTEXT, REASON_CONTEXT_0},
        },
    },
};

struct Request(#[allow(dead_code)] Owned<HANDLE>);
// Handle kernel boleh dipakai dan ditutup dari thread mana pun.
unsafe impl Send for Request {}

static REQUEST: Mutex<Option<Request>> = Mutex::new(None);

fn request() -> windows::core::Result<Request> {
    let reason = HSTRING::from("AI agent di PowerTabs sedang bekerja");
    let context = REASON_CONTEXT {
        Version: 0,
        Flags: POWER_REQUEST_CONTEXT_SIMPLE_STRING,
        Reason: REASON_CONTEXT_0 { SimpleReasonString: PWSTR(reason.as_ptr().cast_mut()) },
    };
    unsafe {
        let handle = Owned::new(PowerCreateRequest(&context)?);
        PowerSetRequest(*handle, PowerRequestSystemRequired)?;
        Ok(Request(handle))
    }
}

#[tauri::command]
pub fn keep_awake(on: bool) -> Res<()> {
    let mut held = REQUEST.lock().unwrap();
    if !on {
        *held = None; // menutup handle melepas permintaannya
    } else if held.is_none() {
        *held = Some(request().map_err(err)?);
    }
    Ok(())
}
