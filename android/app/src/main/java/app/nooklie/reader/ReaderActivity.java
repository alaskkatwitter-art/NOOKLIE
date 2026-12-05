package app.nooklie.reader;

import android.app.Activity;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.os.Bundle;
import android.text.Html;
import android.text.InputFilter;
import android.text.SpannableStringBuilder;
import android.text.TextUtils;
import android.text.style.ForegroundColorSpan;
import android.text.style.ImageSpan;
import android.text.style.URLSpan;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.LinkedHashMap;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.function.Consumer;

public final class ReaderActivity extends Activity {
    private static final String OPEN_READER = "app.nooklie.reader.OPEN_READER";
    private static final int BACKGROUND = Color.rgb(17, 13, 20);
    private static final int SURFACE = Color.rgb(36, 26, 40);
    private static final int FOREGROUND = Color.rgb(255, 241, 249);
    private static final int MUTED = Color.rgb(218, 197, 212);
    private static final int PINK = Color.rgb(255, 156, 204);

    private final NooklieApi api = new NooklieApi();
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final LinkedHashMap<String, JSONObject> stories = new LinkedHashMap<>();
    private Future<?> pending;
    private int generation;
    private LinearLayout content;
    private ScrollView scroll;
    private EditText search;
    private String query = "";
    private int catalogPage;
    private boolean more;
    private int catalogOffset;
    private String storyId;
    private String chapterId;
    private JSONObject storyResponse;
    private int readerSize = 19;
    private boolean libraryMode;
    private boolean refreshLibraryOnResume;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        if (!OPEN_READER.equals(getIntent().getAction())) {
            Intent platform = new Intent(this, PlatformActivity.class);
            platform.putExtra(PlatformActivity.SHOW_LAUNCH_ANIMATION, true);
            startActivity(platform);
            finish();
            return;
        }
        readerSize = getPreferences(MODE_PRIVATE).getInt("readerSize", 19);
        if (state != null) {
            query = state.getString("query", "");
            libraryMode = state.getBoolean("library");
            String savedStory = state.getString("story");
            if (NooklieApi.validId(savedStory)) {
                openStory(savedStory, state.getString("chapter"));
                return;
            }
        }
        if (libraryMode) showLibrary();
        else loadCatalog(true);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (refreshLibraryOnResume) {
            refreshLibraryOnResume = false;
            if (libraryMode && storyId == null) showLibrary();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        state.putString("query", query);
        state.putBoolean("library", libraryMode);
        state.putString("story", storyId);
        state.putString("chapter", chapterId);
        super.onSaveInstanceState(state);
    }

    @Override
    protected void onDestroy() {
        generation++;
        executor.shutdownNow();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (chapterId != null) {
            if (storyResponse == null) openStory(storyId, null);
            else showStory();
        } else if (storyId != null) {
            storyId = null;
            storyResponse = null;
            if (libraryMode) showLibrary();
            else if (stories.isEmpty()) loadCatalog(true);
            else renderCatalog(null, false, catalogOffset);
        } else if (libraryMode) {
            libraryMode = false;
            if (stories.isEmpty()) loadCatalog(true);
            else renderCatalog(null, false, catalogOffset);
        } else {
            super.onBackPressed();
        }
    }

    private void screen() {
        generation++;
        if (pending != null) pending.cancel(true);
        LinearLayout root = column();
        root.setBackgroundColor(BACKGROUND);
        if (Build.VERSION.SDK_INT >= 35) {
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                var area = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(area.left, area.top, area.right, area.bottom);
                return insets;
            });
        } else {
            root.setFitsSystemWindows(true);
        }
        scroll = new ScrollView(this);
        scroll.setVerticalScrollBarEnabled(false);
        scroll.setHorizontalScrollBarEnabled(false);
        scroll.setOverScrollMode(View.OVER_SCROLL_NEVER);
        scroll.setFillViewport(true);
        content = column();
        content.setPadding(dp(20), dp(18), dp(20), dp(30));
        content.setFocusableInTouchMode(true);
        scroll.addView(content);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        content.requestFocus();
    }

    private void loadCatalog(boolean reset) {
        if (reset) {
            catalogPage = 0;
            more = false;
            catalogOffset = 0;
            stories.clear();
        }
        int offset = reset || scroll == null ? 0 : scroll.getScrollY();
        renderCatalog(null, true, offset);
        int requestedPage = catalogPage + 1;
        String requestedQuery = query;
        fetch(() -> api.explore(requestedQuery, requestedPage), result -> {
            JSONArray rows = result.optJSONArray("stories");
            if (rows == null) {
                renderCatalog("Não foi possível carregar as histórias.", false, offset);
                return;
            }
            for (int i = 0; i < rows.length(); i++) {
                JSONObject row = rows.optJSONObject(i);
                if (row != null && NooklieApi.validId(row.optString("id"))) {
                    stories.putIfAbsent(row.optString("id"), row);
                }
            }
            catalogPage = requestedPage;
            more = result.optBoolean("has_more");
            renderCatalog(null, false, offset);
        }, error -> renderCatalog(error, false, offset));
    }

    private void renderCatalog(String error, boolean loading, int offset) {
        screen();
        TextView brand = text("Nooklie", 18, PINK);
        brand.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        content.addView(brand);
        LinearLayout navigation = new LinearLayout(this);
        navigation.addView(button("Biblioteca", this::showLibrary));
        navigation.addView(button("Meu Nooklie", () -> openPlatform(null)));
        content.addView(navigation);
        heading("Explorar histórias", 32);
        LinearLayout searchRow = new LinearLayout(this);
        searchRow.setGravity(Gravity.CENTER_VERTICAL);
        search = new EditText(this);
        search.setSingleLine(true);
        search.setTextColor(FOREGROUND);
        search.setHintTextColor(MUTED);
        search.setHint("Título, fandom ou autor");
        search.setText(query);
        search.setTextSize(16);
        search.setFilters(new InputFilter[] { new InputFilter.LengthFilter(100) });
        search.setImeOptions(EditorInfo.IME_ACTION_SEARCH);
        searchRow.addView(search, new LinearLayout.LayoutParams(0, dp(52), 1));
        searchRow.addView(button("Buscar", this::submitSearch));
        search.setOnEditorActionListener((view, action, event) -> {
            if (action != EditorInfo.IME_ACTION_SEARCH) return false;
            submitSearch();
            return true;
        });
        content.addView(searchRow);
        for (JSONObject row : stories.values()) addStoryCard(row, row.optString("id"), null);
        if (loading) {
            paragraph("Carregando histórias…", MUTED);
        } else if (error != null) {
            paragraph(error, MUTED);
            content.addView(button("Tentar novamente", () -> loadCatalog(catalogPage == 0)));
        } else if (stories.isEmpty()) {
            paragraph("Nenhuma história encontrada.", MUTED);
        } else if (more) {
            content.addView(button("Carregar mais histórias", () -> loadCatalog(false)));
        }
        ScrollView catalogScroll = scroll;
        catalogScroll.post(() -> catalogScroll.scrollTo(0, offset));
    }

    private void submitSearch() {
        query = search.getText().toString().trim();
        getSystemService(InputMethodManager.class).hideSoftInputFromWindow(search.getWindowToken(), 0);
        loadCatalog(true);
    }

    private void showLibrary() {
        libraryMode = true;
        libraryScreen();
        paragraph("Carregando sua biblioteca…", MUTED);
        fetch(api::library, result -> {
            libraryScreen();
            JSONArray items = result.optJSONArray("items");
            if (items == null || items.length() == 0) {
                paragraph("Sua biblioteca está vazia.", MUTED);
                return;
            }
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) continue;
                String id = value(item, "story_id");
                if (NooklieApi.validId(id)) addStoryCard(item, id, value(item, "chapter_id"));
            }
        }, error -> {
            libraryScreen();
            paragraph(error, MUTED);
            content.addView(button("Tentar novamente", this::showLibrary));
        }, () -> {
            libraryScreen();
            paragraph("Entre na sua conta para acessar suas histórias salvas.", MUTED);
            content.addView(button("Entrar no Nooklie", () -> openPlatform("/login")));
        });
    }

    private void libraryScreen() {
        screen();
        content.addView(backButton("Voltar para Explorar", this::onBackPressed));
        heading("Minha biblioteca", 32);
        content.addView(button("Gerenciar biblioteca", () -> openPlatform("/biblioteca")));
    }

    private void addStoryCard(JSONObject row, String id, String savedChapter) {
        String title = value(row, libraryMode ? "story_title" : "title");
        String byline = storyByline(row);
        LinearLayout card = column();
        card.setPadding(dp(16), dp(14), dp(16), dp(14));
        card.setBackground(new RippleDrawable(ColorStateList.valueOf(0x36FF9CCC), rounded(SURFACE), null));
        card.setFocusable(true);
        card.setContentDescription(TextUtils.isEmpty(byline) ? title : title + ", " + byline);
        card.setOnClickListener(view -> {
            if (!libraryMode) catalogOffset = scroll.getScrollY();
            openStory(id, savedChapter);
        });
        TextView label = text(title, 19, FOREGROUND);
        label.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        card.addView(label);
        if (!byline.isEmpty()) card.addView(text(byline, 14, PINK));
        String description = value(row, libraryMode ? "story_description" : "description");
        if (!description.isEmpty()) {
            TextView excerpt = text(description, 15, MUTED);
            excerpt.setMaxLines(2);
            excerpt.setEllipsize(TextUtils.TruncateAt.END);
            excerpt.setPadding(0, dp(7), 0, 0);
            card.addView(excerpt);
        }
        addSpaced(content, card, 12);
    }

    private void openStory(String id, String fromChapter) {
        storyId = id;
        chapterId = null;
        storyResponse = null;
        screen();
        content.addView(backButton(storyBackLabel(), this::onBackPressed));
        paragraph("Carregando história…", MUTED);
        fetch(() -> api.story(id), result -> {
            JSONObject story = result.optJSONObject("story");
            if (story == null || !id.equals(story.optString("id"))) {
                storyError("História indisponível.", id);
                return;
            }
            storyResponse = result;
            if (NooklieApi.validId(fromChapter)) {
                openChapter(fromChapter);
            } else {
                showStory();
            }
        }, error -> storyError(error, id));
    }

    private void storyError(String error, String id) {
        screen();
        content.addView(backButton(storyBackLabel(), this::onBackPressed));
        paragraph(error, MUTED);
        content.addView(button("Tentar novamente", () -> openStory(id, null)));
    }

    private void showStory() {
        chapterId = null;
        screen();
        content.addView(backButton(storyBackLabel(), this::onBackPressed));
        JSONObject story = storyResponse.optJSONObject("story");
        heading(value(story, "title"), 32);
        paragraph(storyByline(story), PINK);
        paragraph(value(story, "description"), FOREGROUND);
        String warning = storyWarning(story);
        if (!warning.isEmpty()) {
            heading("Aviso de conteúdo", 20);
            paragraph(warning, PINK);
        }
        heading("Capítulos", 23);
        JSONArray chapters = storyResponse.optJSONArray("chapters");
        if (chapters == null) chapters = story.optJSONArray("chapters");
        int available = 0;
        if (chapters != null) {
            for (int i = 0; i < chapters.length(); i++) {
                JSONObject chapter = chapters.optJSONObject(i);
                if (chapter == null || !chapter.optBoolean("published")) continue;
                String id = value(chapter, "id");
                if (!NooklieApi.validId(id)) continue;
                available++;
                content.addView(button(value(chapter, "title"), () -> openChapter(id)));
            }
        }
        if (available == 0) paragraph("Nenhum capítulo publicado.", MUTED);
        content.addView(button("Abrir página completa", () -> openPlatform("/historia/" + storyId)));
    }

    private void openChapter(String id) {
        chapterId = id;
        screen();
        content.addView(backButton("Voltar ao sumário", this::showStory));
        paragraph("Carregando capítulo…", MUTED);
        fetch(() -> api.chapter(id), result -> {
            JSONObject chapter = result.optJSONObject("chapter");
            if (chapter == null || !id.equals(chapter.optString("id"))
                    || !storyId.equals(chapter.optString("story_id")) || !chapter.optBoolean("published")) {
                chapterError("Capítulo indisponível.", id);
                return;
            }
            showChapter(id, result, chapter);
        }, error -> chapterError(error, id));
    }

    private void chapterError(String error, String id) {
        screen();
        content.addView(backButton("Voltar ao sumário", this::showStory));
        paragraph(error, MUTED);
        content.addView(button("Tentar novamente", () -> openChapter(id)));
    }

    private void showChapter(String id, JSONObject result, JSONObject chapter) {
        screen();
        content.addView(backButton("Voltar ao sumário", this::showStory));
        JSONObject story = storyResponse.optJSONObject("story");
        paragraph(value(story, "title"), PINK);
        heading(value(chapter, "title"), 30);
        paragraph(storyWarning(story), PINK);
        TextView body = text("", readerSize, FOREGROUND);
        body.setTextIsSelectable(false);
        body.setTypeface(Typeface.SERIF);
        body.setLineSpacing(dp(6), 1.18f);
        body.setText(chapterBody(value(chapter, "body")));
        LinearLayout tools = new LinearLayout(this);
        tools.addView(button("A−", () -> resizeReader(body, -2), "Diminuir tamanho do texto"));
        tools.addView(button("A+", () -> resizeReader(body, 2), "Aumentar tamanho do texto"));
        content.addView(tools);
        addSpaced(content, body, 14);
        addChapterNavigation(result, "previousChapter", "Capítulo anterior");
        addChapterNavigation(result, "nextChapter", "Próximo capítulo");
        content.addView(button("Abrir página completa", () -> openPlatform("/capitulo/" + id)));
    }

    private CharSequence chapterBody(String html) {
        var text = new SpannableStringBuilder(Html.fromHtml(html, Html.FROM_HTML_MODE_LEGACY));
        for (URLSpan link : text.getSpans(0, text.length(), URLSpan.class)) text.removeSpan(link);
        for (ForegroundColorSpan color : text.getSpans(0, text.length(), ForegroundColorSpan.class)) {
            text.removeSpan(color);
        }
        ImageSpan[] images = text.getSpans(0, text.length(), ImageSpan.class);
        for (int i = images.length - 1; i >= 0; i--) {
            ImageSpan image = images[i];
            int start = text.getSpanStart(image);
            int end = text.getSpanEnd(image);
            text.removeSpan(image);
            if (start >= 0 && end >= start) text.replace(start, end, "[Imagem disponível no site]");
        }
        return TextUtils.isEmpty(text) ? "Capítulo sem texto." : text;
    }

    private void addChapterNavigation(JSONObject result, String key, String label) {
        JSONObject reference = result.optJSONObject(key);
        if (reference == null) return;
        String id = value(reference, "id");
        if (NooklieApi.validId(id)) content.addView(button(label, () -> openChapter(id)));
    }

    private void resizeReader(TextView body, int change) {
        readerSize = Math.max(15, Math.min(29, readerSize + change));
        getPreferences(MODE_PRIVATE).edit().putInt("readerSize", readerSize).apply();
        body.setTextSize(readerSize);
    }

    private String storyBackLabel() {
        return libraryMode ? "Voltar à biblioteca" : "Voltar para Explorar";
    }

    private void openPlatform(String path) {
        if (libraryMode) refreshLibraryOnResume = true;
        Intent intent = new Intent(this, PlatformActivity.class);
        if (path != null) intent.putExtra(PlatformActivity.PATH, path);
        startActivity(intent);
    }

    private void fetch(Callable<JSONObject> request, Consumer<JSONObject> success, Consumer<String> failure) {
        fetch(request, success, failure, null);
    }

    private void fetch(Callable<JSONObject> request, Consumer<JSONObject> success,
                       Consumer<String> failure, Runnable loginRequired) {
        int version = generation;
        pending = executor.submit(() -> {
            try {
                JSONObject response = request.call();
                runOnUiThread(() -> {
                    if (version == generation) success.accept(response);
                });
            } catch (Exception error) {
                if (loginRequired != null && error instanceof NooklieApi.ApiError
                        && ((NooklieApi.ApiError) error).status == 401) {
                    runOnUiThread(() -> {
                        if (version == generation) loginRequired.run();
                    });
                    return;
                }
                String message = error instanceof NooklieApi.ApiError
                        && ((NooklieApi.ApiError) error).status == 404
                        ? "Este conteúdo está indisponível para leitura pública."
                        : "Não foi possível carregar. Verifique a conexão e tente novamente.";
                runOnUiThread(() -> {
                    if (version == generation) failure.accept(message);
                });
            }
        });
    }

    private String storyByline(JSONObject story) {
        JSONObject author = story.optJSONObject("author");
        String username = author == null ? "" : value(author, "username");
        String rating = value(story, "rating");
        if (rating.matches("[0-9]+")) rating += "+";
        if (username.isEmpty()) return rating;
        return "@" + username + (rating.isEmpty() ? "" : " · " + rating);
    }

    private String storyWarning(JSONObject story) {
        String warning = value(story, "content_warnings");
        if (warning.isEmpty() && story.optBoolean("has_content_warnings")) {
            return "A obra contém temas sensíveis.";
        }
        return warning;
    }

    private static String value(JSONObject item, String name) {
        return item.isNull(name) ? "" : item.optString(name);
    }

    private LinearLayout column() {
        LinearLayout group = new LinearLayout(this);
        group.setOrientation(LinearLayout.VERTICAL);
        return group;
    }

    private GradientDrawable rounded(int color) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(color);
        shape.setCornerRadius(dp(15));
        return shape;
    }

    private TextView text(CharSequence label, int size, int color) {
        TextView view = new TextView(this);
        view.setText(label);
        view.setTextSize(size);
        view.setTextColor(color);
        return view;
    }

    private void heading(String label, int size) {
        TextView view = text(label, size, FOREGROUND);
        view.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        if (Build.VERSION.SDK_INT >= 28) view.setAccessibilityHeading(true);
        addSpaced(content, view, 12);
    }

    private void paragraph(String label, int color) {
        if (label.isEmpty()) return;
        TextView view = text(label, 16, color);
        view.setLineSpacing(dp(3), 1f);
        addSpaced(content, view, 12);
    }

    private ImageButton backButton(String label, Runnable action) {
        ImageButton button = new ImageButton(this);
        button.setContentDescription(label);
        button.setImageResource(R.drawable.nooklie_back);
        button.setColorFilter(PINK);
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(0x36FF9CCC), rounded(SURFACE), null));
        button.setLayoutParams(new LinearLayout.LayoutParams(dp(48), dp(48)));
        button.setOnClickListener(view -> action.run());
        return button;
    }

    private Button button(String label, Runnable action) {
        return button(label, action, label);
    }

    private Button button(String label, Runnable action, String accessibilityLabel) {
        Button view = new Button(this);
        view.setText(label);
        view.setTextColor(PINK);
        view.setTextSize(15);
        view.setAllCaps(false);
        view.setContentDescription(accessibilityLabel);
        view.setMinHeight(dp(48));
        view.setOnClickListener(clicked -> action.run());
        return view;
    }

    private void addSpaced(LinearLayout parent, View view, int top) {
        LinearLayout.LayoutParams layout = new LinearLayout.LayoutParams(-1, -2);
        layout.topMargin = dp(top);
        parent.addView(view, layout);
    }

    private int dp(int pixels) {
        return Math.round(pixels * getResources().getDisplayMetrics().density);
    }
}
