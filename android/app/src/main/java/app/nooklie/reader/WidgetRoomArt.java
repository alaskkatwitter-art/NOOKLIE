package app.nooklie.reader;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Rect;
import androidx.core.graphics.PathParser;
import org.json.JSONObject;

final class WidgetRoomArt {
    private final Bitmap bitmap = Bitmap.createBitmap(252, 160, Bitmap.Config.ARGB_8888);
    private final Canvas canvas = new Canvas(bitmap);
    private final Paint ink = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);

    private WidgetRoomArt() {}

    // Miniature uses the NookRoom catalog swatches and its original avatar paths.
    private static int swatch(String id) {
        switch (id) {
            case "rose": return 0xffb97887;
            case "dusk": return 0xffbd815f;
            case "moon": return 0xff7673a7;
            case "forest": return 0xff6d8e80;
            case "ginger": return 0xffb36f57;
            case "midnight": return 0xff323861;
            case "linen": return 0xffd3b49e;
            case "berry": return 0xff883f5b;
            case "petal": return 0xffc67c95;
            case "checker": return 0xff84ad99;
            case "blue-stripes": return 0xff747da9;
            case "cloud": return 0xffbacbe7;
            case "amber": return 0xffd99953;
            case "cream": return 0xffd3b49e;
            case "star": return 0xfff1ce82;
            case "mint": return 0xff96c9a7;
            case "mushroom": return 0xffc46a66;
            case "lilac": return 0xffb899df;
            case "fern": return 0xff748653;
            case "sprout": return 0xffa1a46c;
            case "flowers": return 0xffcc6285;
            case "succulent": return 0xff5a9a85;
            case "lavender": return 0xffa08cbd;
            case "cherry": return 0xffeb9cae;
            case "sparkle": return 0xffebbb9a;
            case "moon-garden": return 0xff8e82bb;
            case "reading-club": return 0xff85aa93;
            case "story-cover": return 0xffd694ad;
            case "porcelain": return 0xfff4c0a8;
            case "sand": return 0xffe7ae87;
            case "honey": return 0xffc98a60;
            case "copper": return 0xffa86648;
            case "umber": return 0xff875038;
            case "ebony": return 0xff583328;
            case "crop": return 0xff684043;
            case "coils": return 0xff382737;
            case "long": return 0xff673a4a;
            case "twin-buns": return 0xffa4533d;
            case "braids": return 0xff433042;
            case "shaved": return 0xff594043;
            case "rose-pullover": return 0xffce7596;
            case "denim": return 0xff57749d;
            case "sage": return 0xff7ea183;
            case "plum-pajamas": return 0xff8566a0;
            case "oversized-jacket": return 0xffae9bd3;
            case "sport-stripes": return 0xff447b70;
            case "coquette-knit": return 0xffbf4d64;
            case "stargazer": return 0xff495798;
            case "petal-overalls": return 0xffc76f7e;
            default: return 0xffab7892;
        }
    }

    static Bitmap render(JSONObject decor, Bitmap cover) {
        var room = new WidgetRoomArt();
        room.paintRoom(decor, cover);
        room.paintAvatar(decor);
        return room.bitmap;
    }

    private void rect(int color, float l, float t, float r, float b, float radius) {
        ink.setColor(color);
        canvas.drawRoundRect(l, t, r, b, radius, radius, ink);
    }

    private void oval(int color, float l, float t, float r, float b) {
        ink.setColor(color);
        canvas.drawOval(l, t, r, b, ink);
    }

    private void shape(int color, String path) {
        ink.setColor(color);
        canvas.drawPath(PathParser.createPathFromPathData(path), ink);
    }

    private void paintRoom(JSONObject decor, Bitmap cover) {
        int wall = swatch(decor.optString("wall"));
        int rug = swatch(decor.optString("rug"));
        int plant = swatch(decor.optString("plant"));
        int lamp = swatch(decor.optString("lamp"));
        int print = swatch(decor.optString("print"));
        canvas.drawColor(wall);
        for (int stripe = 12; stripe < 252; stripe += 17) rect(0x1affffff, stripe, 0, stripe + 1, 110, 0);
        rect(NookWidgets.mix(wall, 0xff39243a, .50f), 0, 106, 252, 113, 0);
        rect(0xff65414d, 0, 113, 252, 160, 0);
        for (int plank = 0; plank < 250; plank += 31) {
            shape(0xff81515a, "M" + plank + ",160 l17,-47 h3 l-12,47 z");
        }
        oval(0xff39243a, 45, 118, 208, 154);
        oval(rug, 45, 116, 208, 151);
        if ("cloud".equals(decor.optString("rug"))) {
            for (int puff = 50; puff < 180; puff += 23) oval(rug, puff, 115, puff + 30, 145);
        }
        if ("checker".equals(decor.optString("rug")) || "blue-stripes".equals(decor.optString("rug"))) {
            for (int stripe = 65; stripe < 190; stripe += 17) rect(0x55e1e5f2, stripe, 130, stripe + 8, 140, 1);
        }
        rect(0xff624154, 23, 13, 86, 75, 8);
        rect(NookWidgets.mix(wall, 0xff554e86, .58f), 28, 18, 81, 70, 4);
        oval(0xfff4dcb7, 55, 25, 73, 43);
        rect(0xffa7767c, 52, 18, 56, 70, 0);
        rect(0xffa7767c, 28, 44, 81, 48, 0);
        rect(0xff643b4b, 106, 25, 143, 59, 3);
        rect(print, 110, 29, 139, 55, 2);
        if (cover != null && "story-cover".equals(decor.optString("print"))) {
            canvas.drawBitmap(cover, null, new Rect(113, 29, 136, 55), ink);
        } else if ("moon-garden".equals(decor.optString("print"))) {
            shape(0xfff5e4c2, "M127 33 Q114 35 119 46 Q126 54 133 43 Q121 46 127 33Z");
        } else if ("reading-club".equals(decor.optString("print"))) {
            shape(0xfffaf2cd, "M114 34 Q120 32 124 37 Q130 32 135 34 V48 Q129 47 124 50 Q119 47 114 48Z");
        } else {
            shape(0xfffaf2cd, "M125 33 L128 40 135 42 128 45 125 52 122 45 115 42 122 40Z");
        }
        rect(0xff4e3247, 159, 29, 211, 109, 3);
        for (int shelf = 44; shelf <= 94; shelf += 24) {
            for (int book = 164; book < 195; book += 8) {
                int color = book % 3 == 0 ? 0xff8e9b86 : book % 3 == 1 ? 0xffd29c99 : 0xff8e6fa2;
                rect(color, book, shelf - 9, book + 6, shelf + 3, 1);
            }
            rect(0xff9a6a64, 159, shelf + 3, 211, shelf + 7, 0);
        }
        if (cover != null) canvas.drawBitmap(cover, null, new Rect(194, 74, 208, 96), ink);
        rect(0xff542d47, 28, 80, 76, 130, 12);
        rect(0xffa65d7b, 23, 100, 81, 128, 10);
        rect(0xff85535d, 72, 110, 101, 115, 2);
        rect(0xff6b4651, 77, 115, 80, 131, 1);
        rect(0xff6b4651, 95, 115, 98, 131, 1);
        rect(0xff664a54, 151, 96, 154, 125, 1);
        oval(0xff664a54, 143, 122, 162, 127);
        if ("star".equals(decor.optString("lamp"))) {
            shape(lamp, "M153 74L156 83 166 83 158 89 161 99 153 93 145 99 148 89 140 83 150 83Z");
        } else {
            rect(lamp, 140, 77, 166, 99, "mushroom".equals(decor.optString("lamp")) ? 10 : 5);
        }
        rect(0xffc08a81, 218, 115, 240, 133, 5);
        for (int leaf = 0; leaf < 5; leaf++) {
            canvas.save();
            canvas.rotate(-48 + leaf * 24, 229, 117);
            oval(plant, 225, "succulent".equals(decor.optString("plant")) ? 99 : 88, 233, 117);
            canvas.restore();
        }
    }

    private void paintAvatar(JSONObject decor) {
        int hair = swatch(decor.optString("hair"));
        int skin = swatch(decor.optString("skin"));
        int outfit = swatch(decor.optString("outfit"));
        canvas.save();
        canvas.translate(95, 70);
        canvas.scale(.53f, .53f);
        oval(0x99462941, 13, 138, 87, 148);
        shape(0xff5c4059, "M31 106h38v26H54l-4-12-4 12H31z");
        shape(0xff473247, "M30 129h17v9c0 3-4 4-8 4H23c-2 0-4-3-2-5zm23 0h17l9 8c2 2 0 5-2 5H61c-4 0-8-1-8-4z");
        shape(outfit, "M34 75h32c11 3 17 12 19 31l-12 3-5-10 2 17H30l2-17-5 10-12-3c2-19 8-28 19-31z");
        shape(skin, "M43 67h14v14c-4 5-10 5-14 0z");
        shape(skin, "M20 44c0-18 12-31 30-31s30 13 30 31v11c0 18-13 28-30 28S20 73 20 55z");
        switch (decor.optString("hair")) {
            case "long": shape(hair, "M19 53V42c0-19 11-30 31-30 18 0 31 11 31 30v12l-6-3c-7-4-15-15-18-23-7 8-19 15-30 17l-3 7z"); break;
            case "braids": shape(hair, "M15 83l9 3m52 0 9-3"); break;
            case "crop": shape(hair, "M19 50V39C19 19 31 11 51 11c15 0 30 9 30 27v14l-6-1-4-18c-14 7-27 6-35 2l-7 11-8 4z"); break;
            case "coils": shape(hair, "M19 51c-7-4-8-12-3-17-3-7 1-14 8-15 0-8 9-13 16-10 6-7 17-6 22 0 8-2 16 2 17 10 8 2 11 9 7 15 5 7 2 13-6 17l-6-14c-5 3-12 2-16-2-5 4-11 4-16 0-5 5-12 5-17 3z"); break;
            case "twin-buns": shape(hair, "M19 51V40c0-19 13-29 31-29 19 0 31 13 31 29v12l-6-4c-9-4-18-12-25-24-7 12-17 20-25 24z"); break;
            case "shaved": shape(hair, "M21 40c2-17 13-27 29-27s28 10 29 27c-7-11-16-16-29-16s-22 5-29 16z"); break;
        }
        if ("twin-buns".equals(decor.optString("hair"))) {
            oval(hair, 11, 8, 39, 36);
            oval(hair, 61, 8, 89, 36);
        }
        if ("denim".equals(decor.optString("outfit")) || "petal-overalls".equals(decor.optString("outfit"))) {
            shape(NookWidgets.mix(outfit, 0xff52425c, .25f), "M31 77h8v12h22V77h8v38H31z");
        }
        oval(0xff39283b, 34, 48, 40, 55);
        oval(0xff39283b, 60, 48, 66, 55);
        shape(0xff522f3a, "M46 64q4 4 8 0q-4 7-8 0z");
        canvas.restore();
    }
}
