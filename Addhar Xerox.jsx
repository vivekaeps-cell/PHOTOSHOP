#target photoshop

/*
=========================================================
 Aadhaar A4 Automation - Version 3
 Photoshop JSX
=========================================================

MANUAL STEP BEFORE RUNNING:

1. Front और Back दोनों images खोलें
2. दोनों पर Perspective Crop करें
3. दोनों को Straight / Rotate करें
4. दोनों documents खुले रहने दें
5. यह script चलाएँ

SCRIPT:

- पूछेगा कौन Front है
- दूसरा automatically Back
- नया A4 300 DPI Grayscale बनाएगा
- दोनों cards को maximum possible size देगा
- Left / Right margin = 0.75 cm
- Center gap = 0.25 cm
- Rounded corners
- Front और Back अलग-अलग Groups में
- Front Levels independent
- Back Levels independent
- Levels dialog पर script wait करेगा
- OK के बाद अगला Levels खुलेगा
- कोई final popup नहीं

=========================================================
*/


// ======================================================
// SETTINGS
// ======================================================

var A4_WIDTH_MM  = 210;
var A4_HEIGHT_MM = 297;

var DPI = 300;


// Left + Right margin
// 0.75 cm = 7.5 mm
var SIDE_MARGIN_MM = 7.5;


// Front और Back के बीच gap
// 0.25 cm = 2.5 mm
var CARD_GAP_MM = 2.5;


// Rounded corners
var ROUND_RADIUS_PX = 18;


// Source images automatically close?
var CLOSE_SOURCE_IMAGES = true;


// Aadhaar aspect ratio
// Width : Height
var CARD_RATIO = 53.98 / 85.60;


// ======================================================
// MAIN
// ======================================================

if (app.documents.length < 2) {

    alert(
        "कम से कम 2 images open होनी चाहिए.\n\n" +
        "पहले Front और Back दोनों images खोलें,\n" +
        "Perspective Crop + Rotate करें,\n" +
        "फिर script चलाएँ।"
    );

} else {

    var oldRulerUnits =
        app.preferences.rulerUnits;

    app.preferences.rulerUnits =
        Units.PIXELS;


    try {

        // ==================================================
        // FIND SOURCE IMAGES
        // ==================================================

        var sourceDocs = [];


        for (
            var i = 0;
            i < app.documents.length;
            i++
        ) {

            var d =
                app.documents[i];

            var nm =
                d.name.toLowerCase();


            if (
                nm.match(
                    /\.(jpg|jpeg|png|tif|tiff)$/
                )
            ) {

                sourceDocs.push(d);
            }
        }


        // अगर extension से exactly 2 नहीं मिले
        if (sourceDocs.length != 2) {

            sourceDocs = [];

            for (
                var j = 0;
                j < app.documents.length;
                j++
            ) {

                sourceDocs.push(
                    app.documents[j]
                );
            }
        }


        if (sourceDocs.length != 2) {

            throw new Error(
                "Exactly 2 source images open रखें।"
            );
        }


        // ==================================================
        // ASK WHICH ONE IS FRONT
        // ==================================================

        var frontIndex =
            askWhichIsFront(
                sourceDocs[0].name,
                sourceDocs[1].name
            );


        if (frontIndex == null) {

            throw new Error(
                "User cancelled."
            );
        }


        var frontDoc;
        var backDoc;


        if (frontIndex == 0) {

            frontDoc =
                sourceDocs[0];

            backDoc =
                sourceDocs[1];

        } else {

            frontDoc =
                sourceDocs[1];

            backDoc =
                sourceDocs[0];
        }


        // ==================================================
        // RENAME SOURCE ACTIVE LAYERS
        // ==================================================

        try {

            frontDoc.activeLayer.name =
                "Front";

        } catch (e) {}


        try {

            backDoc.activeLayer.name =
                "Back";

        } catch (e) {}


        // ==================================================
        // CREATE A4
        // ==================================================

        var a4Doc =
            app.documents.add(

                new UnitValue(
                    A4_WIDTH_MM,
                    "mm"
                ),

                new UnitValue(
                    A4_HEIGHT_MM,
                    "mm"
                ),

                DPI,

                "A4_Aadhaar_Print",

                NewDocumentMode.GRAYSCALE,

                DocumentFill.WHITE
            );


        app.activeDocument =
            a4Doc;


        // ==================================================
        // A4 PIXEL SIZE
        // ==================================================

        var a4WidthPx =
            a4Doc.width.as("px");

        var a4HeightPx =
            a4Doc.height.as("px");


        // ==================================================
        // MARGINS + GAP
        // ==================================================

        var sideMarginPx =
            mmToPx(
                SIDE_MARGIN_MM,
                DPI
            );


        var gapPx =
            mmToPx(
                CARD_GAP_MM,
                DPI
            );


        // ==================================================
        // CALCULATE MAXIMUM CARD WIDTH
        // ==================================================

        var availableWidth =
            a4WidthPx
            -
            (sideMarginPx * 2)
            -
            gapPx;


        var cardWidthPx =
            Math.floor(
                availableWidth / 2
            );


        // ==================================================
        // CALCULATE CARD HEIGHT
        // ==================================================

        var cardHeightPx =
            Math.round(
                cardWidthPx *
                CARD_RATIO
            );


        // ==================================================
        // TOP POSITION
        // ==================================================

        var topMarginPx =
            sideMarginPx;


        // ==================================================
        // ================================================
        // FRONT GROUP
        // ================================================
        // ==================================================

        var frontGroup =
            a4Doc.layerSets.add();

        frontGroup.name =
            "FRONT GROUP";


        // ==================================================
        // DUPLICATE FRONT
        // ==================================================

        app.activeDocument =
            frontDoc;


        var frontSourceLayer =
            frontDoc.activeLayer;


        var newFrontLayer =
            frontSourceLayer.duplicate(
                a4Doc,
                ElementPlacement.PLACEATBEGINNING
            );


        app.activeDocument =
            a4Doc;


        newFrontLayer.name =
            "Front";


        // ==================================================
        // MOVE FRONT INTO FRONT GROUP
        // ==================================================

        newFrontLayer.move(
            frontGroup,
            ElementPlacement.INSIDE
        );


        // ==================================================
        // RESIZE FRONT
        // ==================================================

        resizeLayerExact(
            newFrontLayer,
            cardWidthPx,
            cardHeightPx
        );


        // ==================================================
        // POSITION FRONT
        // ==================================================

        moveLayerTo(
            newFrontLayer,
            sideMarginPx,
            topMarginPx
        );


        // ==================================================
        // ROUNDED CORNERS FRONT
        // ==================================================

        roundedMask(
            a4Doc,
            newFrontLayer,
            sideMarginPx,
            topMarginPx,
            cardWidthPx,
            cardHeightPx,
            ROUND_RADIUS_PX
        );


        // ==================================================
        // ================================================
        // BACK GROUP
        // ================================================
        // ==================================================

        var backGroup =
            a4Doc.layerSets.add();

        backGroup.name =
            "BACK GROUP";


        // ==================================================
        // DUPLICATE BACK
        // ==================================================

        app.activeDocument =
            backDoc;


        var backSourceLayer =
            backDoc.activeLayer;


        var newBackLayer =
            backSourceLayer.duplicate(
                a4Doc,
                ElementPlacement.PLACEATBEGINNING
            );


        app.activeDocument =
            a4Doc;


        newBackLayer.name =
            "Back";


        // ==================================================
        // MOVE BACK INTO BACK GROUP
        // ==================================================

        newBackLayer.move(
            backGroup,
            ElementPlacement.INSIDE
        );


        // ==================================================
        // RESIZE BACK
        // ==================================================

        resizeLayerExact(
            newBackLayer,
            cardWidthPx,
            cardHeightPx
        );


        // ==================================================
        // BACK POSITION
        // ==================================================

        var backX =
            sideMarginPx
            +
            cardWidthPx
            +
            gapPx;


        moveLayerTo(
            newBackLayer,
            backX,
            topMarginPx
        );


        // ==================================================
        // ROUNDED CORNERS BACK
        // ==================================================

        roundedMask(
            a4Doc,
            newBackLayer,
            backX,
            topMarginPx,
            cardWidthPx,
            cardHeightPx,
            ROUND_RADIUS_PX
        );


        // ==================================================
        // IMPORTANT:
        // FRONT LEVELS
        // ==================================================

        app.activeDocument =
            a4Doc;


        a4Doc.activeLayer =
            newFrontLayer;


        createLevelsAdjustmentLayer(
            "Levels - Front",
            frontGroup,
            newFrontLayer
        );


        // ==================================================
        // IMPORTANT:
        // BACK LEVELS
        // ==================================================

        app.activeDocument =
            a4Doc;


        a4Doc.activeLayer =
            newBackLayer;


        createLevelsAdjustmentLayer(
            "Levels - Back",
            backGroup,
            newBackLayer
        );


        // ==================================================
        // CLOSE SOURCE DOCUMENTS
        // ==================================================

        if (CLOSE_SOURCE_IMAGES) {

            try {

                frontDoc.close(
                    SaveOptions.DONOTSAVECHANGES
                );

            } catch (e) {}


            try {

                backDoc.close(
                    SaveOptions.DONOTSAVECHANGES
                );

            } catch (e) {}
        }


        // ==================================================
        // FINAL
        // NO POPUP
        // ==================================================

        app.activeDocument =
            a4Doc;


    } catch (err) {

        if (
            err.message !=
            "User cancelled."
        ) {

            alert(
                "Script में समस्या आई:\n\n" +
                err.message
            );
        }


    } finally {

        app.preferences.rulerUnits =
            oldRulerUnits;
    }
}


// ======================================================
// ASK FRONT
// ======================================================

function askWhichIsFront(
    name1,
    name2
) {

    var w =
        new Window(
            "dialog",
            "Aadhaar - Front Side Select करें"
        );


    w.orientation =
        "column";

    w.alignChildren =
        "fill";


    var txt =
        w.add(
            "statictext",
            undefined,
            "कौन-सी image FRONT side है?"
        );


    txt.alignment =
        "center";


    var g =
        w.add("group");


    g.orientation =
        "column";

    g.alignChildren =
        "left";


    var r1 =
        g.add(
            "radiobutton",
            undefined,
            "1. " + name1
        );


    var r2 =
        g.add(
            "radiobutton",
            undefined,
            "2. " + name2
        );


    r1.value =
        true;


    var buttons =
        w.add("group");


    buttons.alignment =
        "center";


    var ok =
        buttons.add(
            "button",
            undefined,
            "FRONT SELECT"
        );


    var cancel =
        buttons.add(
            "button",
            undefined,
            "Cancel"
        );


    var result =
        null;


    ok.onClick =
        function () {

            if (r1.value) {

                result = 0;

            } else {

                result = 1;
            }


            w.close();
        };


    cancel.onClick =
        function () {

            result =
                null;

            w.close();
        };


    w.show();


    return result;
}


// ======================================================
// MM → PIXELS
// ======================================================

function mmToPx(
    mm,
    dpi
) {

    return Math.round(
        mm * dpi / 25.4
    );
}


// ======================================================
// EXACT RESIZE
// ======================================================

function resizeLayerExact(
    layer,
    targetWidth,
    targetHeight
) {

    app.activeDocument.activeLayer =
        layer;


    var b =
        layer.bounds;


    var currentWidth =
        b[2].as("px")
        -
        b[0].as("px");


    var currentHeight =
        b[3].as("px")
        -
        b[1].as("px");


    if (
        currentWidth <= 0 ||
        currentHeight <= 0
    ) {

        throw new Error(
            "Image layer का size read नहीं हो पाया।"
        );
    }


    var scaleX =
        (targetWidth / currentWidth)
        * 100;


    var scaleY =
        (targetHeight / currentHeight)
        * 100;


    layer.resize(
        scaleX,
        scaleY,
        AnchorPosition.MIDDLECENTER
    );
}


// ======================================================
// MOVE LAYER EXACTLY
// ======================================================

function moveLayerTo(
    layer,
    x,
    y
) {

    var b =
        layer.bounds;


    var currentLeft =
        b[0].as("px");


    var currentTop =
        b[1].as("px");


    var dx =
        x - currentLeft;


    var dy =
        y - currentTop;


    layer.translate(
        new UnitValue(
            dx,
            "px"
        ),

        new UnitValue(
            dy,
            "px"
        )
    );
}


// ======================================================
// ROUNDED CORNERS
// ======================================================

function roundedMask(
    doc,
    layer,
    x,
    y,
    width,
    height,
    radius
) {

    app.activeDocument =
        doc;


    doc.activeLayer =
        layer;


    doc.selection.deselect();


    // --------------------------------------------------
    // Rectangle selection
    // --------------------------------------------------

    doc.selection.select(
        [
            [x, y],
            [x + width, y],
            [x + width, y + height],
            [x, y + height]
        ]
    );


    // --------------------------------------------------
    // Round the selection
    // --------------------------------------------------

    try {

        doc.selection.smooth(
            radius
        );

    } catch (e) {}


    // --------------------------------------------------
    // Create mask
    // --------------------------------------------------

    addLayerMaskFromSelection();


    doc.selection.deselect();
}


// ======================================================
// ADD LAYER MASK
// ======================================================

function addLayerMaskFromSelection() {

    var idMk =
        charIDToTypeID(
            "Mk  "
        );


    var desc =
        new ActionDescriptor();


    var idNw =
        charIDToTypeID(
            "Nw  "
        );


    var idChnl =
        charIDToTypeID(
            "Chnl"
        );


    desc.putClass(
        idNw,
        idChnl
    );


    var ref =
        new ActionReference();


    var idMsk =
        charIDToTypeID(
            "Msk "
        );


    ref.putEnumerated(
        idChnl,
        idChnl,
        idMsk
    );


    desc.putReference(
        charIDToTypeID("At  "),
        ref
    );


    desc.putEnumerated(

        charIDToTypeID("Usng"),

        charIDToTypeID("UsrM"),

        charIDToTypeID("RvlS")
    );


    executeAction(
        idMk,
        desc,
        DialogModes.NO
    );
}


// ======================================================
// LEVELS
//
// यह function अब Group के अंदर Levels बनाता है
// और उसी image layer के साथ CLIP करता है.
//
// इससे Front और Back पूरी तरह independent रहेंगे.
// ======================================================

function createLevelsAdjustmentLayer(
    layerName,
    targetGroup,
    targetLayer
) {

    app.activeDocument.activeLayer =
        targetLayer;


    // ==================================================
    // CREATE LEVELS
    // ==================================================

    var desc1 =
        new ActionDescriptor();


    var ref1 =
        new ActionReference();


    ref1.putClass(
        charIDToTypeID("AdjL")
    );


    desc1.putReference(
        charIDToTypeID("null"),
        ref1
    );


    var desc2 =
        new ActionDescriptor();


    var desc3 =
        new ActionDescriptor();


    desc3.putEnumerated(

        stringIDToTypeID(
            "presetKind"
        ),

        stringIDToTypeID(
            "presetKindType"
        ),

        stringIDToTypeID(
            "presetKindDefault"
        )
    );


    desc2.putObject(

        charIDToTypeID("Type"),

        charIDToTypeID("Lvls"),

        desc3
    );


    desc1.putObject(

        charIDToTypeID("Usng"),

        charIDToTypeID("AdjL"),

        desc2
    );


    // ==================================================
    // OPEN LEVELS DIALOG
    //
    // Script यहाँ WAIT करेगा
    // User OK करेगा
    // फिर आगे चलेगा
    // ==================================================

    executeAction(

        charIDToTypeID("Mk  "),

        desc1,

        DialogModes.ALL
    );


    // ==================================================
    // GET CREATED LEVELS LAYER
    // ==================================================

    var levelsLayer =
        app.activeDocument.activeLayer;


    levelsLayer.name =
        layerName;


    // ==================================================
    // MOVE LEVELS INTO CORRECT GROUP
    // ==================================================

    levelsLayer.move(
        targetGroup,
        ElementPlacement.INSIDE
    );


    // ==================================================
    // CLIP LEVELS TO IMAGE
    // ==================================================

    app.activeDocument.activeLayer =
        levelsLayer;


    try {

        levelsLayer.grouped =
            true;

    } catch (e) {

        try {

            app.runMenuItem(
                stringIDToTypeID(
                    "groupEvent"
                )
            );

        } catch (e2) {}
    }


    // ==================================================
    // FINAL ACTIVE LAYER
    // ==================================================

    app.activeDocument.activeLayer =
        levelsLayer;
}