#target photoshop
// Save the current prepared A4 sheet as one compact, grayscale upload PDF.
(function () {
    if (!app.documents.length) { alert("पहले तैयार A4 शीट खोलें।"); return; }
    var sheet = app.activeDocument;
    if (Math.abs(sheet.width.as("mm") - 210) > 1 || Math.abs(sheet.height.as("mm") - 297) > 1) {
        alert("तैयार A4 पोर्ट्रेट शीट चुनकर दोबारा चलाएँ।"); return;
    }
    var folder = Folder.desktop;
    var oldDialogs = app.displayDialogs;
    var copy = null, draft = null;
    try {
        if (!folder.exists) throw Error("Desktop फ़ोल्डर नहीं मिला।");
        var name, output;
        do {
            name = "aad" + new Date().getTime() + Math.floor(1000 + Math.random() * 9000);
            output = new File(folder + "/" + name + ".pdf");
            draft = new File(folder + "/" + name + "_working.pdf");
        } while (output.exists || draft.exists);
        app.displayDialogs = DialogModes.NO;
        copy = sheet.duplicate(name, true);
        copy.flatten();
        if (copy.mode != DocumentMode.GRAYSCALE) copy.changeMode(ChangeMode.GRAYSCALE);
        copy.bitsPerChannel = BitsPerChannelType.EIGHT;
        var settings = new PDFSaveOptions();
        settings.preserveEditing = false;
        settings.embedColorProfile = false;
        settings.encoding = PDFEncoding.JPEG;
        settings.layers = false;
        settings.thumbnail = false;
        var attempts = [[240,8],[240,6],[200,6],[180,5],[150,5]];
        for (var i = 0; i < attempts.length; i++) {
            var dpi = attempts[i][0];
            if (copy.resolution > dpi) {
                copy.resizeImage(undefined, undefined, dpi, ResampleMethod.BICUBIC);
            }
            settings.jpegQuality = attempts[i][1];
            copy.saveAs(draft, settings, true, Extension.LOWERCASE);
            if (!draft.exists || draft.length <= 0) throw Error("PDF सेव नहीं हुई।");
            if (draft.length <= 200000 || i == attempts.length - 1) break;
        }
        var bytes = draft.length;
        if (output.exists || !draft.rename(output.name)) throw Error("PDF को अंतिम नाम नहीं मिल पाया।");
        draft = null;
        if (bytes > 200000) alert("PDF सेव हुई (" + Math.ceil(bytes / 1000) + " KB)। पोर्टल की सीमा जाँचें।\n" + output.fsName);
    } catch (err) {
        alert("PDF सेव करने में समस्या आई।\n" + err.message);
    } finally {
        try { if (draft && draft.exists) draft.remove(); }
        finally {
            try { if (copy) copy.close(SaveOptions.DONOTSAVECHANGES); }
            finally { app.displayDialogs = oldDialogs; app.activeDocument = sheet; }
        }
    }
}());
