#target photoshop

(function () {

    var MAX_BYTES = 49999;
    var MIN_QUALITY = 40;
    var desktop = Folder.desktop;

    var original = null;
    var work = null;
    var output = null;

    var oldDialogs = app.displayDialogs;

    var unique = new Date().getTime() + "_" +
        Math.floor(Math.random() * 1000000);

    var temp = new File(
        Folder.temp.fsName + "/PS50KB_" + unique + ".jpg"
    );

    var best = new File(
        Folder.temp.fsName + "/PS50KB_BEST_" + unique + ".jpg"
    );

    function padNumber(number) {
        var s = String(number);

        while (s.length < 6) {
            s = "0" + s;
        }

        return s;
    }

    function nextOutputFile() {

        var files = desktop.getFiles();
        var highest = 0;

        for (var i = 0; i < files.length; i++) {

            if (!(files[i] instanceof File)) {
                continue;
            }

            var name = decodeURI(files[i].name);

            var match = name.match(
                /^image\s+(\d+)\.jpg$/i
            );

            if (match) {
                highest = Math.max(
                    highest,
                    parseInt(match[1], 10)
                );
            }
        }

        var number = highest + 1;
        var file;

        do {
            file = new File(
                desktop.fsName +
                "/image " +
                padNumber(number++) +
                ".jpg"
            );
        } while (file.exists);

        return file;
    }

    function exportJPEG(quality) {

        if (temp.exists) {
            temp.remove();
        }

        var options = new ExportOptionsSaveForWeb();

        options.format = SaveDocumentType.JPEG;
        options.quality = quality;
        options.optimized = true;
        options.interlaced = false;
        options.includeProfile = false;

        work.exportDocument(
            temp,
            ExportType.SAVEFORWEB,
            options
        );

        var exported = new File(temp.fsName);

        if (!exported.exists || exported.length <= 0) {
            throw new Error("JPEG export failed.");
        }

        return exported.length;
    }

    function keepBest() {

        if (best.exists) {
            best.remove();
        }

        if (!temp.copy(best.fsName)) {
            throw new Error("Temporary file copy failed.");
        }
    }

    function resizeImage(scale) {

        var width = work.width.as("px");
        var height = work.height.as("px");

        var newWidth = Math.max(
            1, Math.floor(width * scale)
        );

        var newHeight = Math.max(
            1, Math.floor(height * scale)
        );

        if (newWidth === width &&
            newHeight === height) {
            return false;
        }

        work.resizeImage(
            UnitValue(newWidth, "px"),
            UnitValue(newHeight, "px"),
            null,
            ResampleMethod.BICUBICSHARPER
        );

        return true;
    }

    try {

        if (app.documents.length === 0) {
            throw new Error("No image is open.");
        }

        app.displayDialogs = DialogModes.NO;

        original = app.activeDocument;

        work = original.duplicate(
            "Temporary_50KB_Export"
        );

        app.activeDocument = work;

        work.flatten();

        if (work.mode !== DocumentMode.RGB) {
            work.changeMode(ChangeMode.RGB);
        }

        if (work.bitsPerChannel !==
            BitsPerChannelType.EIGHT) {

            work.bitsPerChannel =
                BitsPerChannelType.EIGHT;
        }

        // Handle extremely large images.
        var longestSide = Math.max(
            work.width.as("px"),
            work.height.as("px")
        );

        if (longestSide > 4096) {
            resizeImage(4096 / longestSide);
        }

        var completed = false;

        for (var attempt = 0;
             attempt < 30;
             attempt++) {

            // First try maximum JPEG quality.
            var fullSize = exportJPEG(100);

            if (fullSize <= MAX_BYTES) {

                keepBest();
                completed = true;
                break;
            }

            // Test minimum preferred quality.
            var minSize = exportJPEG(MIN_QUALITY);

            if (minSize <= MAX_BYTES) {

                keepBest();

                // Find the highest fitting quality.
                var low = MIN_QUALITY + 1;
                var high = 99;

                while (low <= high) {

                    var middle = Math.floor(
                        (low + high) / 2
                    );

                    var size = exportJPEG(middle);

                    if (size <= MAX_BYTES) {

                        keepBest();
                        low = middle + 1;

                    } else {

                        high = middle - 1;
                    }
                }

                completed = true;
                break;
            }

            // Reduce resolution only when needed.
            var scale = Math.sqrt(
                MAX_BYTES / minSize
            ) * 0.95;

            scale = Math.max(
                0.50,
                Math.min(0.90, scale)
            );

            if (!resizeImage(scale)) {
                break;
            }
        }

        if (!completed ||
            !best.exists ||
            best.length > MAX_BYTES) {

            throw new Error(
                "Could not compress image below 50 KB."
            );
        }

        output = nextOutputFile();

        if (!best.copy(output.fsName)) {
            throw new Error("Desktop save failed.");
        }

        // Final validation.
        var finalFile = new File(output.fsName);

        if (!finalFile.exists ||
            finalFile.length <= 0 ||
            finalFile.length > MAX_BYTES) {

            if (finalFile.exists) {
                finalFile.remove();
            }

            throw new Error(
                "Final file size validation failed."
            );
        }

    } catch (error) {

        alert("50 KB Export Error:\n" + error.message);

    } finally {

        if (work) {
            try {
                work.close(
                    SaveOptions.DONOTSAVECHANGES
                );
            } catch (e) {}
        }

        if (original) {
            try {
                app.activeDocument = original;
            } catch (e) {}
        }

        if (temp.exists) {
            temp.remove();
        }

        if (best.exists) {
            best.remove();
        }

        app.displayDialogs = oldDialogs;
    }

})();