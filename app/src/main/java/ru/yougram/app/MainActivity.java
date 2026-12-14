package ru.yougram.app;

import android.app.Activity;
import android.os.Bundle;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

public class MainActivity extends Activity {
    private static final String PREFS = "yougram_local";
    private static final String OWNER = "smerk";
    private SharedPreferences prefs;
    private int bg = Color.rgb(12, 17, 34), panel = Color.rgb(25, 33, 58), accent = Color.rgb(91, 105, 255), white = Color.WHITE, muted = Color.rgb(170, 181, 207);
    private LinearLayout root;

    @Override public void onCreate(Bundle state) { super.onCreate(state); getWindow().setStatusBarColor(bg); getWindow().setNavigationBarColor(bg); prefs = getSharedPreferences(PREFS, MODE_PRIVATE); String nick = prefs.getString("nickname", null); if (nick == null) showLogin(); else showHome(nick); }

    private GradientDrawable shape(int color, int radius) { GradientDrawable d = new GradientDrawable(); d.setColor(color); d.setCornerRadius(radius); return d; }
    private TextView text(String value, int size, int color, boolean bold) { TextView t = new TextView(this); t.setText(value); t.setTextSize(size); t.setTextColor(color); if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD); return t; }
    private void base() { root = new LinearLayout(this); root.setOrientation(LinearLayout.VERTICAL); root.setPadding(22, 24, 22, 20); root.setBackgroundColor(bg); setContentView(root); }
    private void showLogin() {
        base(); root.setGravity(Gravity.CENTER_VERTICAL);
        TextView logo = text("Y", 42, white, true); logo.setGravity(Gravity.CENTER); logo.setBackground(shape(accent, 28)); LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(86,86); lp.gravity = Gravity.CENTER_HORIZONTAL; root.addView(logo, lp);
        TextView title = text("YouGram", 32, white, true); title.setGravity(Gravity.CENTER); title.setPadding(0,20,0,8); root.addView(title);
        TextView subtitle = text("Общение начинается с ника", 15, muted, false); subtitle.setGravity(Gravity.CENTER); subtitle.setPadding(0,0,0,30); root.addView(subtitle);
        EditText nick = new EditText(this); nick.setSingleLine(true); nick.setHint("Твой никнейм"); nick.setTextColor(white); nick.setHintTextColor(muted); nick.setPadding(18,14,18,14); nick.setBackground(shape(panel,22)); root.addView(nick, new LinearLayout.LayoutParams(-1,58));
        Button enter = button("Продолжить"); LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(-1,56); bp.topMargin=16; root.addView(enter,bp);
        TextView note = text("Без номера телефона и SMS. Это локальный демонстрационный вход: аккаунты пока не синхронизируются между устройствами.", 12, muted, false); note.setPadding(4,22,4,0); root.addView(note);
        enter.setOnClickListener(v -> { String name = nick.getText().toString().trim().replace("@", ""); if (!name.matches("[A-Za-z0-9_]{3,24}")) { nick.setError("Используй 3–24 латинских символа, цифры или _"); return; } prefs.edit().putString("nickname", name).apply(); showHome(name); });
    }
    private Button button(String label) { Button b = new Button(this); b.setText(label); b.setTextColor(white); b.setAllCaps(false); b.setTextSize(15); b.setTypeface(Typeface.DEFAULT, Typeface.BOLD); b.setBackground(shape(accent,20)); return b; }
    private void showHome(String nick) {
        base(); LinearLayout header = new LinearLayout(this); header.setGravity(Gravity.CENTER_VERTICAL); header.setOrientation(LinearLayout.HORIZONTAL);
        TextView title = text("YouGram",27,white,true); header.addView(title,new LinearLayout.LayoutParams(0,-2,1)); TextView profile = text("@"+nick+(nick.equalsIgnoreCase(OWNER)?"  👑 OWNER":""),13,muted,true); header.addView(profile); root.addView(header);
        TextView welcome = text("Твои сообщения",15,muted,false); welcome.setPadding(0,20,0,22); root.addView(welcome);
        addChat("YouGram", "Добро пожаловать! Это начало твоего мессенджера.", "Y");
        addChat("Избранное", "Сохраняй важные сообщения здесь", "★");
        addChat("Объявления", "Новости и обновления YouGram", "＃");
        if (nick.equalsIgnoreCase(OWNER)) { Button admin = button("Панель владельца · OWNER"); LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-1,54); p.topMargin=20; root.addView(admin,p); admin.setOnClickListener(v -> showAdmin(nick)); }
        View spacer = new View(this); root.addView(spacer,new LinearLayout.LayoutParams(1,0,1)); Button logout = button("Выйти из профиля"); root.addView(logout,new LinearLayout.LayoutParams(-1,52)); logout.setOnClickListener(v -> { prefs.edit().remove("nickname").apply(); showLogin(); });
        TextView disclaimer = text("Прототип интерфейса · сообщения пока демонстрационные",11,muted,false); disclaimer.setGravity(Gravity.CENTER); disclaimer.setPadding(0,12,0,0); root.addView(disclaimer);
    }
    private void addChat(String name, String message, String icon) { LinearLayout card = new LinearLayout(this); card.setGravity(Gravity.CENTER_VERTICAL); card.setPadding(14,14,14,14); card.setBackground(shape(panel,20)); TextView avatar=text(icon,20,white,true); avatar.setGravity(Gravity.CENTER); avatar.setBackground(shape(accent,18)); card.addView(avatar,new LinearLayout.LayoutParams(48,48)); LinearLayout info=new LinearLayout(this); info.setOrientation(LinearLayout.VERTICAL); info.setPadding(14,0,0,0); info.addView(text(name,16,white,true)); info.addView(text(message,12,muted,false)); card.addView(info); LinearLayout.LayoutParams cp=new LinearLayout.LayoutParams(-1,-2); cp.bottomMargin=10; root.addView(card,cp); }
    private void showAdmin(String nick) { if (!nick.equalsIgnoreCase(OWNER)) { showHome(nick); return; } base(); root.addView(text("OWNER",13,accent,true)); root.addView(text("Панель владельца",27,white,true)); TextView desc=text("Привет, smerk. Здесь будет управление пользователями, жалобами и чатами после подключения защищённого сервера.",14,muted,false); desc.setPadding(0,18,0,24); root.addView(desc); root.addView(text("Пока доступен только демонстрационный экран. Проверка владельца на сервере ещё не реализована.",13,muted,false)); View spacer=new View(this); root.addView(spacer,new LinearLayout.LayoutParams(1,0,1)); Button back=button("Назад"); root.addView(back,new LinearLayout.LayoutParams(-1,54)); back.setOnClickListener(v->showHome(nick)); }
}
