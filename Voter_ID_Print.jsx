#target photoshop
/* e-EPIC batch fold-and-laminate layout. Photoshop ExtendScript (ES3).
   Select the original, password-free PDFs. No need to open them manually. */
(function () {
    var picked = File.openDialog("Select e-EPIC Voter ID PDF files", "*.pdf", true);
    if (!picked) return;
    var files = picked instanceof Array ? picked : [picked];
    var pdfs = [];
    for (var i=0; i<files.length; i++) {
        if (files[i] && /\.pdf$/i.test(files[i].name)) pdfs.push(files[i]);
    }
    if (!pdfs.length) { alert("No PDF selected."); return; }

    var dpi=300, pageW=210, pageH=297, cardW=85.6, cardH=54;
    var top=5, perSheet=5, overlap=0.8;
    var crop={
        front:{x0:0.0535,y0:0.1111,x1:0.4670,y1:0.2967},
        back: {x0:0.5478,y0:0.1111,x1:0.9627,y1:0.2967}
    };
    var oldUnits=app.preferences.rulerUnits;
    var oldDialogs=app.displayDialogs;
    var sheets=[], processed=0, errors=[], layout=null, source=null, opened=false;
    function px(mm) { return mm*dpi/25.4; }
    function pad(n) { return (n<10?"0":"")+n; }
    function makeSheet() {
        layout=app.documents.add(UnitValue(pageW,"mm"), UnitValue(pageH,"mm"), dpi,
            "Voter ID Fold A4 "+pad(sheets.length+1), NewDocumentMode.RGB, DocumentFill.WHITE);
        sheets.push(layout);
    }
    function place(doc, side, x, y, fileName) {
        app.activeDocument=doc;
        var r=crop[side], w=doc.width.as("px"), h=doc.height.as("px");
        var x0=Math.round(w*r.x0), y0=Math.round(h*r.y0);
        var x1=Math.round(w*r.x1), y1=Math.round(h*r.y1);
        doc.selection.select([[x0,y0],[x1,y0],[x1,y1],[x0,y1]]);
        // PDF import creates a single raster layer; Copy Merged is unavailable
        // on some Photoshop 2026 installations when only one layer exists.
        doc.selection.copy(false);
        doc.selection.deselect();
        app.activeDocument=layout;
        layout.paste();
        var layer=layout.activeLayer;
        layer.name=pad(processed+1)+" "+side+" - "+fileName;
        var b=layer.bounds, bw=b[2].as("px")-b[0].as("px"), bh=b[3].as("px")-b[1].as("px");
        if (bw<=0 || bh<=0) throw new Error("Empty card selection");
        layer.resize(100*px(cardW)/bw,100*px(cardH)/bh,AnchorPosition.MIDDLECENTER);
        b=layer.bounds;
        layer.translate(UnitValue(px(x)-b[0].as("px"),"px"),UnitValue(px(y)-b[1].as("px"),"px"));
        return layer;
    }
    try {
        app.preferences.rulerUnits=Units.PIXELS;
        app.displayDialogs=DialogModes.NO;
        for(var j=0;j<pdfs.length;j++) {
            var file=pdfs[j], newLayers=[], newSheet=false;
            try {
                var opt=new PDFOpenOptions();
                opt.antiAlias=true;
                opt.resolution=dpi;
                opt.cropPage=CropToType.MEDIABOX;
                opt.mode=OpenDocumentMode.RGB;
                opt.page=1;
                opt.usePageNumber=true;
                var before=app.documents.length;
                app.open(file,opt);
                source=app.activeDocument;
                opened=app.documents.length>before;
                var ratio=source.width.as("px")/source.height.as("px");
                if(Math.abs(ratio-0.7071)>0.035) throw new Error("Different page layout; expected standard portrait e-EPIC PDF");
                if(processed%perSheet===0) { makeSheet(); newSheet=true; }
                var x=(pageW-2*cardW)/2, y=top+(processed%perSheet)*cardH;
                newLayers.push(place(source,"back",x+cardW-overlap,y,file.name));
                newLayers.push(place(source,"front",x,y,file.name));
                processed++;
            } catch(e) {
                errors.push(file.name+": "+e.message+(e.line?" (line "+e.line+")":""));
                if(layout) {
                    try {
                        app.activeDocument=layout;
                        for(var k=newLayers.length-1;k>=0;k--) newLayers[k].remove();
                        if(newSheet) { layout.close(SaveOptions.DONOTSAVECHANGES); sheets.pop(); layout=sheets.length?sheets[sheets.length-1]:null; }
                    } catch(cleanupError) {}
                }
            } finally {
                if(source && opened) { try { app.activeDocument=source; source.close(SaveOptions.DONOTSAVECHANGES); } catch(ignore) {} }
                source=null; opened=false;
            }
        }
        if(sheets.length) app.activeDocument=sheets[0];
    } catch(fatal) {
        errors.push(fatal.message+(fatal.line?" (line "+fatal.line+")":""));
    } finally {
        app.preferences.rulerUnits=oldUnits;
        app.displayDialogs=oldDialogs;
    }
    alert("Ready: "+processed+" voter card pair(s) on "+sheets.length+" A4 sheet(s).\n"+
        "85.6 x 54 mm each side | 300 PPI | Actual Size 100%."+
        (errors.length?"\n\nSkipped / errors:\n"+errors.join("\n"):""));
})();
