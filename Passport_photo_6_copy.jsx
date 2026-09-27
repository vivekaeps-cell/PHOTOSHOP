#target photoshop

(function () {

    // ============================================================
    // PASSPORT PHOTO - 6 UP A4
    // Photoshop Legacy ExtendScript (.jsx)
    // ============================================================

    var OLD_RULER_UNITS = app.preferences.rulerUnits;
    var OLD_TYPE_UNITS = app.preferences.typeUnits;

    var RAW_W_CM = 3.5;
    var RAW_H_CM = 4.5;
    var PPI = 300;

    // 0.2 cm total canvas expansion = 0.1 cm on each side.
    var PREPARED_W_CM = 3.7;
    var PREPARED_H_CM = 4.7;
    var CANVAS_ADD_CM = 0.2;

    var STROKE_PX = 3;

    var A4_W_CM = 21.0;
    var A4_H_CM = 29.7;

    // Final A4 outside margin.
    var MARGIN_CM = 0.40;

    // Existing Save Photos - Copy.jsx location/numbering.
    var SAVE_FOLDER = "D:\\Photoshop\\Record\\";

    // ------------------------------------------------------------
    // Fast, non-modal message.
    // ------------------------------------------------------------
    function message(text, seconds) {
        var w = null;

        try {
            w = new Window("palette", "Passport Photo");
            w.orientation = "column";
            w.alignChildren = ["fill", "top"];
            w.margins = 12;

            var t = w.add("statictext", undefined, text, {
                multiline: true
            });

            t.preferredSize = [330, 55];

            w.show();
            w.update();

            var until = (new Date()).getTime() + (seconds * 1000);

            while ((new Date()).getTime() < until) {
                try { w.update(); } catch (e1) {}
                $.sleep(75);
            }

            try { w.close(); } catch (e2) {}

        } catch (e) {
            // Never replace the script with an alert/OK dialog.
        }
    }


    function cmToPx(cm) {
        return (cm * PPI) / 2.54;
    }


    function pxToCm(px) {
        return (px * 2.54) / PPI;
    }


    function pxClose(actual, target, tolerance) {
        return Math.abs(actual - target) <= tolerance;
    }


    function setRGB(r, g, b) {
        var c = new SolidColor();
        c.rgb.red = r;
        c.rgb.green = g;
        c.rgb.blue = b;
        app.foregroundColor = c;
    }


    // ------------------------------------------------------------
    // Detect EXACTLY one of the two supported input states.
    //
    // RAW:
    //     3.5 x 4.5 cm @ 300 PPI
    //
    // PREPARED:
    //     3.7 x 4.7 cm @ 300 PPI
    //
    // Photoshop stores image dimensions as whole pixels, therefore
    // a 1-pixel tolerance is used around the mathematically rounded
    // target pixel dimensions. This is not a ratio-only check.
    // ------------------------------------------------------------
    function getPhotoState(doc) {

        var ppi = Number(doc.resolution);

        if (Math.abs(ppi - PPI) > 0.5) {
            return "INVALID";
        }

        var w = Math.round(doc.width.as("px"));
        var h = Math.round(doc.height.as("px"));

        var rawW = Math.round(cmToPx(RAW_W_CM));
        var rawH = Math.round(cmToPx(RAW_H_CM));

        var preparedW = Math.round(cmToPx(PREPARED_W_CM));
        var preparedH = Math.round(cmToPx(PREPARED_H_CM));

        if (
            pxClose(w, rawW, 1) &&
            pxClose(h, rawH, 1)
        ) {
            return "RAW";
        }

        if (
            pxClose(w, preparedW, 1) &&
            pxClose(h, preparedH, 1)
        ) {
            return "PREPARED";
        }

        return "INVALID";
    }


    // ------------------------------------------------------------
    // Prepare RAW 3.5 x 4.5 photo.
    // ------------------------------------------------------------
    function prepareRawPhoto(doc) {

        // Add 0.2 cm total canvas, centered.
        var addPx = Math.round(cmToPx(CANVAS_ADD_CM));

        doc.resizeCanvas(
            UnitValue(doc.width.as("px") + addPx, "px"),
            UnitValue(doc.height.as("px") + addPx, "px"),
            AnchorPosition.MIDDLECENTER
        );

        // Add white layer behind the photo.
        var photoLayer = doc.activeLayer;
        var whiteLayer = doc.artLayers.add();
        whiteLayer.name = "White Border";

        setRGB(255, 255, 255);

        doc.activeLayer = whiteLayer;
        doc.selection.selectAll();

        doc.selection.fill(
            app.foregroundColor,
            ColorBlendMode.NORMAL,
            100,
            false
        );

        doc.selection.deselect();

        whiteLayer.move(
            photoLayer,
            ElementPlacement.PLACEAFTER
        );

        // Merge photo with white border.
        doc.activeLayer = photoLayer;
        photoLayer.merge();

        // Add 3 px black stroke INSIDE the prepared image.
        setRGB(0, 0, 0);

        doc.selection.selectAll();

        doc.selection.stroke(
            app.foregroundColor,
            STROKE_PX,
            StrokeLocation.INSIDE,
            ColorBlendMode.NORMAL,
            100,
            false
        );

        doc.selection.deselect();
    }


    // ------------------------------------------------------------
    // Existing save logic:
    // D:\Photoshop\Record\00001.psd, 00002.psd...
    // ------------------------------------------------------------
    function saveSource(doc) {

        var folder = new Folder(SAVE_FOLDER);

        if (!folder.exists) {
            folder.create();
        }

        if (!folder.exists) {
            throw new Error(
                "Save folder not available:\n" + SAVE_FOLDER
            );
        }

        var files = folder.getFiles("*.psd");
        var maxNumber = 0;

        for (var i = 0; i < files.length; i++) {

            var match = files[i].name.match(/^(\d{5})\.psd$/i);

            if (match) {
                var n = parseInt(match[1], 10);

                if (n > maxNumber) {
                    maxNumber = n;
                }
            }
        }

        var nextNumber = maxNumber + 1;
        var sequentialNumber =
            ("00000" + nextNumber).slice(-5);

        var file = new File(
            SAVE_FOLDER + sequentialNumber + ".psd"
        );

        var options = new PhotoshopSaveOptions();

        doc.saveAs(
            file,
            options,
            true
        );

        return file.fsName;
    }


    // ------------------------------------------------------------
    // Create A4, 300 PPI, RGB, white.
    // ------------------------------------------------------------
    function createA4() {

        var widthPx = Math.round(cmToPx(A4_W_CM));
        var heightPx = Math.round(cmToPx(A4_H_CM));

        return app.documents.add(
            UnitValue(widthPx, "px"),
            UnitValue(heightPx, "px"),
            PPI,
            "Passport Photos - A4",
            NewDocumentMode.RGB,
            DocumentFill.WHITE,
            1,
            BitsPerChannelType.EIGHT,
            "sRGB IEC61966-2.1"
        );
    }


    // ------------------------------------------------------------
    // Paste one prepared image into A4.
    // ------------------------------------------------------------
    function pastePhoto(doc) {

        doc.paste();

        var layer = doc.activeLayer;
        layer.name = "Passport Photo 1";

        return layer;
    }


    // ------------------------------------------------------------
    // Six photos, one horizontal row.
    //
    // A4 width = 21 cm
    // Left/right margin = 0.4 cm
    // Usable width = 20.2 cm
    //
    // Five joins overlap by 3 px.
    // Therefore the visible black join remains 3 px.
    // No stroke is removed or erased.
    // ------------------------------------------------------------
    function arrangeSix(doc, firstLayer) {

        var pageWidth = doc.width.as("px");
        var marginPx = cmToPx(MARGIN_CM);

        var usableWidth =
            pageWidth - (2 * marginPx);

        var targetWidth =
            (usableWidth + (5 * STROKE_PX)) / 6;

        var bounds = firstLayer.bounds;

        var currentWidth =
            bounds[2].as("px") - bounds[0].as("px");

        var scale =
            (targetWidth / currentWidth) * 100;

        // Uniform resize preserves 3.7:4.7 aspect ratio.
        firstLayer.resize(
            scale,
            scale,
            AnchorPosition.TOPLEFT
        );

        // First photo: 0.4 cm from left and top.
        bounds = firstLayer.bounds;

        firstLayer.translate(
            UnitValue(
                marginPx - bounds[0].as("px"),
                "px"
            ),
            UnitValue(
                marginPx - bounds[1].as("px"),
                "px"
            )
        );

        var layers = [firstLayer];

        // Five duplicates.
        for (var i = 1; i < 6; i++) {

            var previous = layers[i - 1];
            var copy = previous.duplicate();

            copy.name = "Passport Photo " + (i + 1);

            var previousBounds = previous.bounds;
            var copyBounds = copy.bounds;

            // Exactly 3 px overlap.
            var wantedLeft =
                previousBounds[2].as("px") - STROKE_PX;

            var dx =
                wantedLeft - copyBounds[0].as("px");

            copy.translate(
                UnitValue(dx, "px"),
                UnitValue(0, "px")
            );

            layers.push(copy);
        }

        // Correct only sub-pixel/rounding drift so the complete row
        // has exactly the requested 0.4 cm outer margins.
        var left =
            layers[0].bounds[0].as("px");

        var right =
            layers[5].bounds[2].as("px");

        var wantedLeft = marginPx;
        var wantedRight = pageWidth - marginPx;

        var leftCorrection = wantedLeft - left;

        if (Math.abs(leftCorrection) > 0.01) {
            for (var j = 0; j < layers.length; j++) {
                layers[j].translate(
                    UnitValue(leftCorrection, "px"),
                    UnitValue(0, "px")
                );
            }
        }

        right =
            layers[5].bounds[2].as("px");

        var rightCorrection = wantedRight - right;

        if (Math.abs(rightCorrection) > 0.01) {
            for (var k = 0; k < layers.length; k++) {
                layers[k].translate(
                    UnitValue(rightCorrection, "px"),
                    UnitValue(0, "px")
                );
            }
        }
    }


    // ============================================================
    // MAIN
    // ============================================================

    try {

        app.preferences.rulerUnits = Units.PIXELS;
        app.preferences.typeUnits = TypeUnits.PIXELS;

        if (app.documents.length === 0) {
            message(
                "NO PHOTO OPEN\nOpen the photo first.",
                1.0
            );
            return;
        }

        var source = app.activeDocument;
        var state = getPhotoState(source);

        // --------------------------------------------------------
        // RAW 3.5 x 4.5:
        // Prepare -> copy -> save -> close -> A4.
        // --------------------------------------------------------
        if (state === "RAW") {

            prepareRawPhoto(source);

            source.selection.selectAll();
            source.selection.copy(true);
            source.selection.deselect();

            var savedPath = saveSource(source);

            source.close(
                SaveOptions.DONOTSAVECHANGES
            );

            var a4Raw = createA4();

            var firstRaw =
                pastePhoto(a4Raw);

            arrangeSix(
                a4Raw,
                firstRaw
            );

            message(
                "COMPLETED\n6 photos ready on A4.",
                1.0
            );

            return;
        }

        // --------------------------------------------------------
        // PREPARED 3.7 x 4.7:
        // DO NOT edit it.
        // DO NOT add canvas.
        // DO NOT add white border.
        // DO NOT add stroke.
        // DO NOT save it again.
        // Just copy -> close -> A4 arrangement.
        // --------------------------------------------------------
        if (state === "PREPARED") {

            source.selection.selectAll();
            source.selection.copy(true);
            source.selection.deselect();

            source.close(
                SaveOptions.DONOTSAVECHANGES
            );

            var a4Prepared = createA4();

            var firstPrepared =
                pastePhoto(a4Prepared);

            arrangeSix(
                a4Prepared,
                firstPrepared
            );

            message(
                "COMPLETED\n6 photos ready on A4.",
                1.0
            );

            return;
        }

        // --------------------------------------------------------
        // Anything else = STOP.
        // --------------------------------------------------------
        message(
            "CROP REQUIRED\n\n" +
            "Use exactly:\n" +
            "3.5 x 4.5 cm @ 300 PPI",
            1.5
        );

    } catch (err) {

        // Unexpected errors are shown briefly and automatically.
        message(
            "SCRIPT ERROR\n\n" +
            String(err.message || err) +
            (err.line ? "\nLine: " + err.line : ""),
            3.0
        );

    } finally {

        app.preferences.rulerUnits = OLD_RULER_UNITS;
        app.preferences.typeUnits = OLD_TYPE_UNITS;
    }

})();
