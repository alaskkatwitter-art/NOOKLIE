package app.nooklie.reader;

final class PageLoadState {
    private String activeUrl;
    private boolean contentVisible;

    void started(String url) {
        activeUrl = withoutFragment(url);
        contentVisible = false;
    }

    String activeUrl() {
        return activeUrl;
    }

    boolean committed(String url) {
        if (!matches(url)) return false;
        contentVisible = true;
        return true;
    }

    boolean canShowConnectionError(String url) {
        return !contentVisible && matches(url);
    }

    private boolean matches(String url) {
        return activeUrl != null && activeUrl.equals(withoutFragment(url));
    }

    private static String withoutFragment(String url) {
        int fragment = url.indexOf('#');
        return fragment == -1 ? url : url.substring(0, fragment);
    }
}
