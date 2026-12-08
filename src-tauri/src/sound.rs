//! Небольшой системный сигнал для случая, когда нативные уведомления
//! выключены, но пользователь оставил звук включённым.

#[cfg(target_os = "windows")]
#[link(name = "user32")]
unsafe extern "system" {
    fn MessageBeep(u_type: u32) -> i32;
}

pub fn play() {
    #[cfg(target_os = "windows")]
    {
        const MB_ICONASTERISK: u32 = 0x0000_0040;
        // SAFETY: MessageBeep не требует выделения памяти и не удерживает
        // указатели после возврата.
        unsafe {
            let _ = MessageBeep(MB_ICONASTERISK);
        }
    }

    #[cfg(target_os = "macos")]
    {
        let _ = spawn_and_reap("/usr/bin/afplay", &["/System/Library/Sounds/Glass.aiff"]);
    }

    #[cfg(all(unix, not(target_os = "macos"), not(target_os = "android")))]
    {
        if spawn_and_reap("canberra-gtk-play", &["-i", "message"]) {
            return;
        }
        if spawn_and_reap(
            "paplay",
            &["/usr/share/sounds/freedesktop/stereo/message.oga"],
        ) {
            return;
        }
        let _ = spawn_and_reap("aplay", &["-q", "/usr/share/sounds/alsa/Front_Center.wav"]);
    }
}

#[cfg(all(unix, not(target_os = "macos"), not(target_os = "android")))]
fn spawn_and_reap(program: &str, args: &[&str]) -> bool {
    match std::process::Command::new(program).args(args).spawn() {
        Ok(mut child) => {
            std::thread::spawn(move || {
                let _ = child.wait();
            });
            true
        }
        Err(_) => false,
    }
}
