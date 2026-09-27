#target photoshop

(function () {

    // ============================================================
    // PASSPORT PHOTO - 6 UP A4
    // Legacy Photoshop JSX / ExtendScript
    // ============================================================

    var OLD_RULER_UNITS = app.preferences.rulerUnits;
    var OLD_TYPE_UNITS = app.preferences.typeUnits;

    // Allowed input states ONLY:
    // RAW      = 3.5 x 4.5 cm @ 300 PPI
    // PREPARED = 3.7 x 4.7 cm @ 300 PPI

    var RAW_W_CM = 3.5;
    var RAW_H_CM = 4.5;

    var PREP_W_CM = 3.7;
    var PREP_H_CM = 4.7;

    var PPI = 300;

    // RAW preparation: +0.2 cm total canvas.
    var CANVAS_ADD_CM = 0.2;

    // Final border.
    var STROKE_PX = 3;

    // A4.
    var A4_W_CM = 21.0;
    var A4_H_CM = 29.7;

    // A4 outer safety margin.
    var MARGIN_CM = 0.40;

    // Existing save location / numbering logic.
    var SAVE_FOLDER = "D:\\Photoshop\\Record\\";


    // ------------------------------------------------------------
    // Short non-blocking message.
    // ------------------------------------------------------------
    function showMessage(text, seconds) {

        var win = null;

        try {

            win = new Window("palette", "Passport Photo");
            win.orientation = "column";
            win.alignChildren = ["fill", "top"];
            win.margins = 10;

            var label = win.add(
                "statictext",
                undefined,
                text,
                { multiline: true }
            );

            label.preferredSize = [330, 55];

            win.show();
            win.update();

            var endTime =
                (new Date()).getTime() +
                (seconds * 1000);

            while ((new Date()).getTime() < endTime) {
                try {
                    win.update();
                } catch (ignore1) {}

                $.sleep(60);
            }

            try {
                win.close();
            } catch (ignore2) {}

        } catch (uiError) {
            try {
                if (win !== null) {
                    win.close();
                }
            } catch (ignore3) {}
        }
    }


    function cmToPx(cm) {
        return (cm * PPI) / 2.54;
    }


    function setRGB(r, g, b) {

        var color = new SolidColor();

        color.rgb.red = r;
        color.rgb.green = g;
        color.rgb.blue = b;

        app.foregroundColor = color;
    }


    function pixelsMatch(actual, expected) {
        return Math.round(actual) === Math.round(expected);
    }


    // ------------------------------------------------------------
    // STRICT TWO-STATE DETECTION
    //
    // We deliberately do NOT use ratio-only validation.
    // The document must match the expected pixel dimensions at 300 PPI.
    //
    // 3.5 cm @ 300 = 413 px
    // 4.5 cm @ 300 = 531 px
    //
    // 3.7 cm @ 300 = 437 px
    // 4.7 cm @ 300 = 555 px
    // ------------------------------------------------------------
    function detectState(doc) {

        var resolution = Number(doc.resolution);

        if (Math.abs(resolution - PPI) > 0.5) {
            return "INVALID";
        }

        var widthPx =
            Math.round(doc.width.as("px"));

        var heightPx =
            Math.round(doc.height.as("px"));

        var rawW =
            Math.round(cmToPx(RAW_W_CM));

        var rawH =
            Math.round(cmToPx(RAW_H_CM));

        var prepW =
            Math.round(cmToPx(PREP_W_CM));

        var prepH =
            Math.round(cmToPx(PREP_H_CM));


        if (
            pixelsMatch(widthPx, rawW) &&
            pixelsMatch(heightPx, rawH)
        ) {
            return "RAW";
        }


        if (
            pixelsMatch(widthPx, prepW) &&
            pixelsMatch(heightPx, prepH)
        ) {
            return "PREPARED";
        }


        return "INVALID";
    }


    // ------------------------------------------------------------
    // Prepare RAW photo.
    //
    // IMPORTANT FIX:
    // If the source is a Photoshop Background layer, converting it
    // to a normal layer prevents the "Move is not currently
    // available" / Error 174 situation when positioning White Border.
    // ------------------------------------------------------------
    function prepareRawPhoto(doc) {

        var photoLayer = doc.activeLayer;


        // A locked Photoshop Background layer cannot have another
        // layer placed beneath it. Convert it to a normal layer.
        if (photoLayer.isBackgroundLayer) {
            photoLayer.isBackgroundLayer = false;
        }


        // Add 0.2 cm total canvas, centered.
        var addPx =
            Math.round(cmToPx(CANVAS_ADD_CM));

        doc.resizeCanvas(
            UnitValue(
                Math.round(doc.width.as("px")) + addPx,
                "px"
            ),
            UnitValue(
                Math.round(doc.height.as("px")) + addPx,
                "px"
            ),
            AnchorPosition.MIDDLECENTER
        );


        // Create white layer.
        var whiteLayer =
            doc.artLayers.add();

        whiteLayer.name = "White Border";


        // Fill white.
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


        // Put White Border BELOW the photo.
        //
        // Since a Background layer was converted above, this move
        // is now valid and does not try to move below a Background.
        whiteLayer.move(
            photoLayer,
            ElementPlacement.PLACEAFTER
        );


        // Select photo and merge white border into it.
        doc.activeLayer = photoLayer;

        photoLayer.merge();


        // Add 3 px black stroke INSIDE the final canvas.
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
    // Save source as:
    // D:\Photoshop\Record\00001.psd
    // D:\Photoshop\Record\00002.psd
    // etc.
    // ------------------------------------------------------------
    function saveSource(doc) {

        var folder =
            new Folder(SAVE_FOLDER);

        if (!folder.exists) {
            folder.create();
        }

        if (!folder.exists) {
            throw new Error(
                "Save folder not available:\n" +
                SAVE_FOLDER
            );
        }


        var files =
            folder.getFiles("*.psd");

        var maxNumber = 0;


        for (var i = 0; i < files.length; i++) {

            var match =
                files[i].name.match(
                    /^(\d{5})\.psd$/i
                );

            if (match) {

                var n =
                    parseInt(match[1], 10);

                if (n > maxNumber) {
                    maxNumber = n;
                }
            }
        }


        var nextNumber =
            ("00000" + (maxNumber + 1))
            .slice(-5);


        var file =
            new File(
                SAVE_FOLDER +
                nextNumber +
                ".psd"
            );


        var options =
            new PhotoshopSaveOptions();


        doc.saveAs(
            file,
            options,
            true,
            Extension.LOWERCASE
        );


        return file.fsName;
    }


    // ------------------------------------------------------------
    // Create A4 300 PPI RGB white.
    // ------------------------------------------------------------
    function createA4() {

        var widthPx =
            Math.round(
                (A4_W_CM * PPI) / 2.54
            );

        var heightPx =
            Math.round(
                (A4_H_CM * PPI) / 2.54
            );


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
    // Paste copied photo.
    // ------------------------------------------------------------
    function pastePhoto(doc) {

        app.activeDocument = doc;

        doc.paste();

        var layer =
            doc.activeLayer;

        layer.name =
            "Passport Photo 1";

        return layer;
    }


    // ------------------------------------------------------------
    // Arrange six photos in one horizontal row.
    //
    // A4 width = 21 cm
    // margins = 0.4 + 0.4 = 0.8 cm
    // usable = 20.2 cm
    //
    // Five adjacent joins overlap by 3 px.
    // Therefore strokes remain present and the visible join is 3 px.
    // ------------------------------------------------------------
    function arrangeSix(doc, firstLayer) {

        app.activeDocument = doc;


        var pageWidth =
            doc.width.as("px");

        var marginPx =
            (MARGIN_CM * PPI) / 2.54;

        var usableWidth =
            pageWidth -
            (2 * marginPx);


        var targetWidth =
            (usableWidth +
            (5 * STROKE_PX)) / 6;


        var bounds =
            firstLayer.bounds;

        var currentWidth =
            bounds[2].as("px") -
            bounds[0].as("px");


        var scalePercent =
            (targetWidth / currentWidth) *
            100;


        // Uniform resize: ratio unchanged.
        firstLayer.resize(
            scalePercent,
            scalePercent,
            AnchorPosition.TOPLEFT
        );


        // Exact 0.4 cm from left.
        bounds =
            firstLayer.bounds;


        firstLayer.translate(
            UnitValue(
                marginPx -
                bounds[0].as("px"),
                "px"
            ),
            UnitValue(
                marginPx -
                bounds[1].as("px"),
                "px"
            )
        );


        var layers =
            [firstLayer];


        // Duplicate five times.
        for (var i = 1; i < 6; i++) {

            var previous =
                layers[i - 1];

            var copy =
                previous.duplicate();


            copy.name =
                "Passport Photo " +
                (i + 1);


            var previousBounds =
                previous.bounds;

            var copyBounds =
                copy.bounds;


            // Overlap exactly 3 px.
            var wantedLeft =
                previousBounds[2].as("px") -
                STROKE_PX;


            var dx =
                wantedLeft -
                copyBounds[0].as("px");


            copy.translate(
                UnitValue(dx, "px"),
                UnitValue(0, "px")
            );


            layers.push(copy);
        }


        // Correct tiny rounding drift at the outer edges.
        var left =
            layers[0].bounds[0].as("px");

        var right =
            layers[5].bounds[2].as("px");


        var desiredLeft =
            marginPx;

        var desiredRight =
            pageWidth -
            marginPx;


        var leftCorrection =
            desiredLeft -
            left;


        if (Math.abs(leftCorrection) > 0.01) {

            for (var j = 0; j < layers.length; j++) {

                layers[j].translate(
                    UnitValue(
                        leftCorrection,
                        "px"
                    ),
                    UnitValue(
                        0,
                        "px"
                    )
                );
            }
        }


        right =
            layers[5].bounds[2].as("px");


        var rightCorrection =
            desiredRight -
            right;


        if (Math.abs(rightCorrection) > 0.01) {

            for (var k = 0; k < layers.length; k++) {

                layers[k].translate(
                    UnitValue(
                        rightCorrection,
                        "px"
                    ),
                    UnitValue(
                        0,
                        "px"
                    )
                );
            }
        }
    }


    // ============================================================
    // MAIN
    // ============================================================

    try {

        app.preferences.rulerUnits =
            Units.PIXELS;

        app.preferences.typeUnits =
            TypeUnits.PIXELS;


        if (app.documents.length === 0) {

            showMessage(
                "NO PHOTO OPEN\n" +
                "Open the photo first.",
                0.9
            );

            return;
        }


        var source =
            app.activeDocument;


        var state =
            detectState(source);


        // --------------------------------------------------------
        // RAW 3.5 x 4.5 @ 300
        // --------------------------------------------------------
        if (state === "RAW") {

            prepareRawPhoto(source);


            // Copy final prepared pixels.
            source.selection.selectAll();

            source.selection.copy(true);

            source.selection.deselect();


            // Save prepared PSD.
            var savedPath =
                saveSource(source);


            // Close source.
            source.close(
                SaveOptions.DONOTSAVECHANGES
            );


            // Create A4.
            var a4 =
                createA4();


            var first =
                pastePhoto(a4);


            arrangeSix(
                a4,
                first
            );


            showMessage(
                "COMPLETED\n" +
                "6 photos ready on A4.",
                0.9
            );


            return;
        }


        // --------------------------------------------------------
        // PREPARED 3.7 x 4.7 @ 300
        //
        // NO canvas expansion.
        // NO white border.
        // NO stroke.
        // NO source save.
        // Directly arrange.
        // --------------------------------------------------------
        if (state === "PREPARED") {

            source.selection.selectAll();

            source.selection.copy(true);

            source.selection.deselect();


            source.close(
                SaveOptions.DONOTSAVECHANGES
            );


            var a4Prepared =
                createA4();


            var firstPrepared =
                pastePhoto(a4Prepared);


            arrangeSix(
                a4Prepared,
                firstPrepared
            );


            showMessage(
                "COMPLETED\n" +
                "6 photos ready on A4.",
                0.9
            );


            return;
        }


        // --------------------------------------------------------
        // Anything else = STOP.
        // --------------------------------------------------------
        showMessage(
            "CROP REQUIRED\n" +
            "3.5 x 4.5 cm @ 300 PPI",
            1.2
        );


    } catch (err) {

        showMessage(
            "SCRIPT ERROR\n" +
            String(err.message || err) +
            "\nLine: " +
            String(err.line || "?"),
            3.0
        );


    } finally {

        app.preferences.rulerUnits =
            OLD_RULER_UNITS;

        app.preferences.typeUnits =
            OLD_TYPE_UNITS;
    }

})();
