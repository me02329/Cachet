fn main() {
    println!("cargo:rerun-if-changed=icon.ico");
    println!("cargo:rerun-if-changed=../web/build/index.html");
    #[cfg(windows)]
    {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("icon.ico")
            .set("ProductName", "Cachet")
            .set("FileDescription", "Cachet, email header reader")
            .set("OriginalFilename", "Cachet.exe");
        if let Err(e) = res.compile() {
            println!("cargo:warning=icône non embarquée : {e}");
        }
    }
}
