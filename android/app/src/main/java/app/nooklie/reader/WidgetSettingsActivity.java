package app.nooklie.reader;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.Spinner;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.util.Locale;

public class WidgetSettingsActivity extends Activity {
    private static final int INVALID = AppWidgetManager.INVALID_APPWIDGET_ID;
    private static final int SURFACE = 0xff160f1b;
    private static final int MUTED = 0xffe2cddd;
    private LinearLayout content;
    private int widgetId;
    private NookWidgets.Kind kind;
    private FrameLayout preview;
    private Switch visibility;
    private Switch images;
    private Switch gradient;
    private SeekBar opacity;
    private Spinner colors;
    private EditText custom;
    private boolean ready;
    private final int[] palette = {NookWidgets.PINK, 0xffc8adff, 0xffc2e2b5, 0xffffd69e, 0xffb5dfff};

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        setResult(RESULT_CANCELED);
        widgetId = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, INVALID);
        kind = NookWidgets.kindFor(this, widgetId);
        if ((widgetId != INVALID && kind == null) || (launcherConfiguration() && kind == null)) {
            finish();
            return;
        }
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setBackgroundColor(SURFACE);
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(20), dp(12), dp(20), dp(24));
        scroll.addView(content);
        if (Build.VERSION.SDK_INT >= 30) {
            scroll.setOnApplyWindowInsetsListener((view, insets) -> {
                var edges = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
                return insets;
            });
        } else {
            scroll.setFitsSystemWindows(true);
        }
        setContentView(scroll);
        action("Voltar", this::finish);
        heading(kind == null ? "NookWidgets" : kind.label);
        if (kind == null) collection();
        else editor();
    }

    protected boolean launcherConfiguration() { return false; }

    private void collection() {
        paragraph("Toque e segure a tela inicial, abra Widgets e procure por Nooklie. O tamanho depende da grade do seu aparelho.");
        paragraph("Seus widgets começam no modo discreto. Ative o conteúdo pessoal em cada widget que quiser mostrar na tela inicial.");
        AppWidgetManager manager = AppWidgetManager.getInstance(this);
        int position = 0;
        for (NookWidgets.Kind current : NookWidgets.Kind.values()) {
            int[] ids = current.ids(this);
            int index = ++position;
            var decoration = new NookWidgets.Settings(false, true, palette[(index - 1) % palette.length], 100, true);
            var example = new WidgetSnapshots.Record(null, current == NookWidgets.Kind.SHELF
                    ? "4×2 ou 4×4" : current == NookWidgets.Kind.STATS ? "2×2, 4×2 ou 4×4"
                    : current == NookWidgets.Kind.ROOM ? "2×2 ou 4×4" : "2×2 ou 4×2");
            showPreview(content, current, decoration, example, true);
            for (int i = 0; i < ids.length; i++) {
                int id = ids[i];
                action("Configurar " + current.label + (ids.length > 1 ? " " + (i + 1) : ""),
                        () -> startActivity(new Intent(this, WidgetSettingsActivity.class)
                                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)));
            }
            if (Build.VERSION.SDK_INT >= 26 && manager.isRequestPinAppWidgetSupported()) {
                action("Adicionar " + current.label, () -> {
                    if (!manager.requestPinAppWidget(current.component(this), null, null)) {
                        Toast.makeText(this, "Abra o seletor de widgets da tela inicial.", Toast.LENGTH_SHORT).show();
                    }
                });
            }
        }
    }

    private void editor() {
        var settings = NookWidgets.settings(this, widgetId);
        preview = new FrameLayout(this);
        content.addView(preview, previewSize());
        visibility = toggle("Mostrar conteúdo pessoal", settings.visible);
        images = toggle(kind == NookWidgets.Kind.SHELF ? "Mostrar capas e permitir abrir as obras"
                : kind == NookWidgets.Kind.ROOM ? "Mostrar quarto e avatar"
                : "Mostrar capa da leitura", settings.images);
        images.setVisibility(kind == NookWidgets.Kind.SHELF || kind == NookWidgets.Kind.READING
                || kind == NookWidgets.Kind.ROOM ? View.VISIBLE : View.GONE);
        paragraph("O conteúdo fica visível para quem puder ver sua tela inicial.");
        gradient = toggle("Fundo em degradê", settings.gradient);
        paragraph("Cor de destaque");
        colors = new Spinner(this);
        colors.setContentDescription("Cor de destaque");
        var adapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_item,
                new String[] {"Rosa Nooklie", "Lavanda", "Sálvia", "Âmbar", "Azul", "Cor personalizada"});
        adapter.setDropDownViewResource(android.R.layout.simple_spinner_dropdown_item);
        colors.setAdapter(adapter);
        int selected = palette.length;
        for (int i = 0; i < palette.length; i++) if (palette[i] == settings.color) selected = i;
        colors.setSelection(selected);
        content.addView(colors, new LinearLayout.LayoutParams(-1, dp(48)));
        custom = new EditText(this);
        custom.setContentDescription("Cor hexadecimal");
        custom.setText(String.format(Locale.ROOT, "#%06X", settings.color & 0xffffff));
        custom.setSingleLine(true);
        custom.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_CAP_CHARACTERS);
        custom.setVisibility(selected == palette.length ? View.VISIBLE : View.GONE);
        content.addView(custom);
        paragraph("Opacidade do fundo");
        opacity = new SeekBar(this);
        opacity.setMin(65);
        opacity.setMax(100);
        opacity.setProgress(settings.opacity);
        opacity.setContentDescription("Opacidade do fundo");
        content.addView(opacity, new LinearLayout.LayoutParams(-1, dp(44)));
        action("Salvar widget", this::save);
        for (Switch option : new Switch[] {visibility, images, gradient}) {
            option.setOnCheckedChangeListener((button, checked) -> updatePreview());
        }
        colors.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() {
            @Override public void onItemSelected(android.widget.AdapterView<?> parent, View view, int p, long id) {
                custom.setVisibility(p == palette.length ? View.VISIBLE : View.GONE);
                updatePreview();
            }
            @Override public void onNothingSelected(android.widget.AdapterView<?> parent) {}
        });
        custom.addTextChangedListener(new android.text.TextWatcher() {
            @Override public void beforeTextChanged(CharSequence text, int start, int count, int after) {}
            @Override public void onTextChanged(CharSequence text, int start, int before, int count) { updatePreview(); }
            @Override public void afterTextChanged(android.text.Editable text) {}
        });
        opacity.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar bar, int progress, boolean user) { updatePreview(); }
            @Override public void onStartTrackingTouch(SeekBar bar) {}
            @Override public void onStopTrackingTouch(SeekBar bar) {}
        });
        ready = true;
        updatePreview();
    }

    private NookWidgets.Settings values() {
        int selected = colors.getSelectedItemPosition();
        String hex = custom.getText().toString().trim();
        int color = selected >= 0 && selected < palette.length ? palette[selected]
                : hex.matches("#[0-9a-fA-F]{6}") ? Color.parseColor(hex) : NookWidgets.PINK;
        return new NookWidgets.Settings(visibility.isChecked(), images.isChecked(), color,
                opacity.getProgress(), gradient.isChecked());
    }

    private void updatePreview() {
        if (!ready) return;
        preview.removeAllViews();
        var settings = values();
        var options = AppWidgetManager.getInstance(this).getAppWidgetOptions(widgetId);
        boolean wide = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) >= 205;
        boolean tall = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT) >= 195;
        var record = WidgetSnapshots.read(this, kind, settings.visible);
        var views = NookWidgets.view(this, kind, INVALID, settings, record, wide, tall);
        preview.getLayoutParams().height = dp(tall ? 210 : 113);
        preview.requestLayout();
        preview.addView(views.apply(this, preview), new FrameLayout.LayoutParams(-1, -1));
    }

    private void save() {
        if (NookWidgets.kindFor(this, widgetId) != kind) {
            finish();
            return;
        }
        if (colors.getSelectedItemPosition() == palette.length
                && !custom.getText().toString().trim().matches("#[0-9a-fA-F]{6}")) {
            custom.setError("Use uma cor no formato #FF9DCE");
            return;
        }
        NookWidgets.save(this, widgetId, values());
        setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId));
        finish();
    }

    private void showPreview(LinearLayout parent, NookWidgets.Kind current, NookWidgets.Settings settings,
                             WidgetSnapshots.Record record, boolean wide) {
        FrameLayout frame = new FrameLayout(this);
        parent.addView(frame, previewSize());
        var views = NookWidgets.view(this, current, INVALID, settings, record, wide, false);
        frame.addView(views.apply(this, frame), new FrameLayout.LayoutParams(-1, -1));
    }

    private LinearLayout.LayoutParams previewSize() {
        var size = new LinearLayout.LayoutParams(-1, dp(109));
        size.topMargin = dp(12);
        size.bottomMargin = dp(8);
        return size;
    }

    private void heading(String text) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(28);
        view.setTextColor(NookWidgets.WHITE);
        view.setTypeface(null, android.graphics.Typeface.BOLD);
        if (Build.VERSION.SDK_INT >= 28) view.setAccessibilityHeading(true);
        content.addView(view);
    }

    private void paragraph(String text) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextSize(14);
        view.setTextColor(MUTED);
        view.setPadding(0, dp(8), 0, dp(8));
        content.addView(view);
    }

    private Switch toggle(String text, boolean checked) {
        Switch control = new Switch(this);
        control.setText(text);
        control.setChecked(checked);
        control.setTextColor(NookWidgets.WHITE);
        control.setGravity(Gravity.CENTER_VERTICAL);
        content.addView(control, new LinearLayout.LayoutParams(-1, dp(52)));
        return control;
    }

    private void action(String label, Runnable execute) {
        Button button = new Button(this);
        button.setAllCaps(false);
        button.setText(label);
        button.setOnClickListener(view -> execute.run());
        content.addView(button, new LinearLayout.LayoutParams(-1, dp(48)));
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
