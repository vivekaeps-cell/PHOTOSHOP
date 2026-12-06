#target photoshop

/*
  Aadhaar fold-and-laminate batch layout for Photoshop.
  ES3-style JavaScript; intended for Photoshop versions with JavaScript scripting.

  Select one or more one-page e-Aadhaar PDFs. Photoshop opens each at 300 ppi
  using the Media Box; enter each PDF's password when Photoshop asks. Up to
  five front/back pairs are placed per portrait A4 page. The back's inner
  border and gray fringe are cleared beneath the front border at the fold.

  Crop rectangles are calibrated for the standard one-page e-Aadhaar PDF
  layout used by the previous script. Other PDF page designs need calibration.
*/

(function () {
    // Prefer File.openDialog so one run can select multiple PDFs.
    var picked = null;
    try {
        if (typeof File != "undefined" && File.openDialog) {
            picked = File.openDialog(
                "Select one or more e-Aadhaar PDF files (enter each PDF password when asked)",
                "*.pdf",
                true
            );
        }
    } catch (dialogError) {
        picked = null;
    }
    if (!picked) {
        try {
            if (app.openDialog) picked = app.openDialog();
        } catch (legacyDialogError) {
            picked = null;
        }
    }
    if (!picked) return;

    var files = [];
    if (picked instanceof Array) {
        files = picked;
    } else if (picked && typeof picked.length == "number" && picked.length > 0 && picked[0]) {
        for (var f = 0; f < picked.length; f++) files.push(picked[f]);
    } else {
        files.push(picked);
    }
    var pdfFiles = [];
    for (var fi = 0; fi < files.length; fi++) {
        if (files[fi] && files[fi].name && files[fi].name.toLowerCase().indexOf(".pdf") == files[fi].name.length - 4) {
            pdfFiles.push(files[fi]);
        }
    }
    files = pdfFiles;
    if (files.length < 1) {
        alert("No PDF files were selected.");
        return;
    }

    var oldUnits = app.preferences.rulerUnits;
    var oldForeground = app.foregroundColor;
    app.preferences.rulerUnits = Units.PIXELS;

    var dpi = 300;
    function mmToPx(mm) { return mm * dpi / 25.4; }
    var pageWmm = 210;
    var pageHmm = 297;
    var cardWmm = 85.6;
    var cardHmm = 54;
    // The back overlaps the front at the fold; its inner border and gray fringe
    // are cleared beneath that overlap, leaving one fold line.
    var seamOverlapMm = 0.80;
    var topMm = 5;
    var rowGapMm = 0;
    var perSheet = 5;
    var crop = {
      // Stop the front at the outside edge of its inner fold stroke.
      front: { x0: 0.076, x1: 0.4955, y0: 0.721, y1: 0.929 },
      // Begin the back at its inner black fold stroke. This removes the narrow
      // center strip and vertical print before that stroke from the reference.
      back:  { x0: 0.5065, x1: 0.925, y0: 0.721, y1: 0.929 }
    };

    var sheets = [];
    var processed = 0;
    var skipped = 0;
    var pageNo = 0;
    var layout = null;

    function makeSheet() {
        pageNo++;
        layout = app.documents.add(
            UnitValue(pageWmm, "mm"),
            UnitValue(pageHmm, "mm"),
            dpi,
            "Aadhaar Fold A4 " + (pageNo < 10 ? "0" : "") + pageNo,
            NewDocumentMode.RGB,
            DocumentFill.WHITE
        );
        sheets.push(layout);
    }

    function addCard(source, side, row, targetXmm, targetYmm) {
        var sw = source.width.as("px");
        var sh = source.height.as("px");
        var r = crop[side];
        var x0 = Math.round(sw * r.x0);
        var x1 = Math.round(sw * r.x1);
        var y0 = Math.round(sh * r.y0);
        var y1 = Math.round(sh * r.y1);

        app.activeDocument = source;
        source.selection.select([[x0,y0],[x1,y0],[x1,y1],[x0,y1]]);
        source.selection.copy(true);
        source.selection.deselect();

        app.activeDocument = layout;
        layout.paste();
        var layer = layout.activeLayer;
        layer.name = "Card " + (processed + 1) + " " + (side == "front" ? "Front" : "Back");

        var b = layer.bounds;
        var w = b[2].as("px") - b[0].as("px");
        var h = b[3].as("px") - b[1].as("px");
        layer.resize(mmToPx(cardWmm) / w * 100, mmToPx(cardHmm) / h * 100, AnchorPosition.MIDDLECENTER);
        b = layer.bounds;
        layer.translate(
            UnitValue(mmToPx(targetXmm) - b[0].as("px"), "px"),
            UnitValue(mmToPx(targetYmm) - b[1].as("px"), "px")
        );

        if (side == "back") {
            // Remove the back crop's own inner black stroke beneath the fold.
            // The front is pasted afterward, so its original border remains
            // visible as one clean line with the correct source thickness.
            b = layer.bounds;
            var foldX0 = b[0].as("px");
            var foldY0 = b[1].as("px");
            var foldX1 = foldX0 + mmToPx(seamOverlapMm);
            var foldY1 = b[3].as("px");
            var white = new SolidColor();
            white.rgb.red = 255;
            white.rgb.green = 255;
            white.rgb.blue = 255;
            layout.selection.select([[foldX0,foldY0],[foldX1,foldY0],[foldX1,foldY1],[foldX0,foldY1]]);
            layout.selection.fill(white, ColorBlendMode.NORMAL, 100, false);
            layout.selection.deselect();
        }
    }

    try {
        for (var i = 0; i < files.length; i++) {
            var pdfOptions = null;
            try {
                pdfOptions = new PDFOpenOptions();
                pdfOptions.antiAlias = true;
                pdfOptions.resolution = dpi;
                pdfOptions.cropPage = CropToType.MEDIABOX;
                pdfOptions.mode = OpenDocumentMode.RGB;
                pdfOptions.page = 1;
                pdfOptions.usePageNumber = true;
            } catch (optionError) {
                pdfOptions = null;
            }

            var beforeCount = app.documents.length;
            if (pdfOptions) app.open(files[i], pdfOptions);
            else app.open(files[i]);

            var source = app.activeDocument;
            var openedByScript = app.documents.length > beforeCount;
            var ratio = source.width.as("px") / source.height.as("px");
            if (Math.abs(ratio - (612 / 792)) > 0.08) {
                skipped++;
                alert("Skipped a PDF because its page size/layout is different from the standard e-Aadhaar template:\n" + files[i].name);
                if (openedByScript) source.close(SaveOptions.DONOTSAVECHANGES);
                continue;
            }

            if (processed % perSheet == 0) makeSheet();
            var row = processed % perSheet;
            var pairWmm = cardWmm * 2;
            var leftXmm = (pageWmm - pairWmm) / 2;
            var yMm = topMm + row * (cardHmm + rowGapMm);

            // Place back first so the front border overlays its matching stroke.
            addCard(source, "back", row, leftXmm + cardWmm - seamOverlapMm, yMm);
            addCard(source, "front", row, leftXmm, yMm);
            processed++;

            if (openedByScript) source.close(SaveOptions.DONOTSAVECHANGES);
        }

        if (processed === 0) {
            alert("No compatible e-Aadhaar PDFs were laid out.");
            return;
        }
        app.activeDocument = sheets[sheets.length - 1];
        alert(
            "Ready: " + processed + " card pair(s) on " + sheets.length + " A4 sheet(s).\n" +
            "Each pair: front left + back right, 85.6 x 54 mm each.\n" +
            "The back inner stroke and gray fringe are hidden under the front border, leaving one fold line. Top margin: 5 mm; rows touch vertically.\n" +
            (skipped ? ("Skipped incompatible files: " + skipped + "\n") : "") +
            "Save each A4 sheet as PSD or PDF."
        );
    } catch (e) {
        alert("The batch stopped: " + e.message + "\nCompleted pairs: " + processed + ".");
    } finally {
        app.preferences.rulerUnits = oldUnits;
        app.foregroundColor = oldForeground;
    }
})();
