package sv.doctor.campo;
import android.app.*;import android.content.*;import android.view.*;import android.widget.*;
/** The title and action buttons remain outside the bounded scroll body. */
final class Dialogs {
 static void show(Activity a,String title,String text,String positive,Runnable yes,String negative,Runnable no){
  TextView message=new TextView(a);message.setText(text);message.setTextSize(16);message.setPadding(24,16,24,16);
  ScrollView scroll=new ScrollView(a){protected void onMeasure(int w,int h){super.onMeasure(w,MeasureSpec.makeMeasureSpec((int)(getResources().getDisplayMetrics().heightPixels*.58f),MeasureSpec.AT_MOST));}};scroll.setFillViewport(false);scroll.addView(message);
  AlertDialog.Builder builder=new AlertDialog.Builder(a).setTitle(title).setView(scroll).setPositiveButton(positive,(d,w)->{if(yes!=null)yes.run();});
  if(negative!=null)builder.setNegativeButton(negative,(d,w)->{if(no!=null)no.run();});
  AlertDialog dialog=builder.create();dialog.setOnCancelListener(d->{if(no!=null)no.run();});dialog.show();
  if("Descargar actualización".equals(positive)){
   Button download=dialog.getButton(DialogInterface.BUTTON_POSITIVE);
   float density=a.getResources().getDisplayMetrics().density;
   android.graphics.drawable.GradientDrawable background=new android.graphics.drawable.GradientDrawable();
   background.setColor(0xff1457ae);
   background.setCornerRadius(10*density);
   download.setBackground(new android.graphics.drawable.RippleDrawable(
     android.content.res.ColorStateList.valueOf(0x33ffffff),background,null));
   download.setTextColor(0xffffffff);
   download.setAllCaps(false);
   download.setSingleLine(false);
   download.setMaxLines(2);
   download.setMinHeight((int)(48*density));
   download.setPadding((int)(14*density),(int)(7*density),(int)(14*density),(int)(7*density));
  }
  if(dialog.getWindow()!=null)dialog.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.WRAP_CONTENT);
  if(dialog.getWindow()!=null)dialog.getWindow().getDecorView().post(()->{int limit=(int)(a.getResources().getDisplayMetrics().heightPixels*.8f);if(dialog.getWindow()!=null&&dialog.getWindow().getDecorView().getHeight()>limit)dialog.getWindow().setLayout(ViewGroup.LayoutParams.MATCH_PARENT,limit);});
 }
 private Dialogs(){}
}
