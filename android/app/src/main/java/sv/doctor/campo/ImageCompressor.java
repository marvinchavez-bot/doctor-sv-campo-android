package sv.doctor.campo;
import android.content.*;import android.graphics.*;import android.net.Uri;import androidx.exifinterface.media.ExifInterface;import androidx.core.content.FileProvider;import java.io.*;import java.util.UUID;
final class ImageCompressor {
 static final int MAX_BYTES=120*1024,MAX_SIDE=900,QUALITY=70;
 static Uri compress(Context context,Uri uri)throws Exception{
  String mime=context.getContentResolver().getType(uri);if(mime==null||!mime.startsWith("image/"))return uri;
  BitmapFactory.Options info=new BitmapFactory.Options();info.inJustDecodeBounds=true;try(InputStream in=context.getContentResolver().openInputStream(uri)){BitmapFactory.decodeStream(in,null,info);}
  if(info.outWidth<=0||info.outHeight<=0)throw new IOException("No se pudo leer la fotografía");
  BitmapFactory.Options opts=new BitmapFactory.Options();opts.inSampleSize=1;while(Math.max(info.outWidth,info.outHeight)/opts.inSampleSize>1800)opts.inSampleSize*=2;
  Bitmap bitmap;try(InputStream in=context.getContentResolver().openInputStream(uri)){bitmap=BitmapFactory.decodeStream(in,null,opts);}if(bitmap==null)throw new IOException("Imagen inválida");
  try(InputStream in=context.getContentResolver().openInputStream(uri)){ExifInterface exif=new ExifInterface(in);Matrix m=new Matrix();if(exif.isFlipped())m.postScale(-1,1);m.postRotate(exif.getRotationDegrees());Bitmap rotated=Bitmap.createBitmap(bitmap,0,0,bitmap.getWidth(),bitmap.getHeight(),m,true);if(rotated!=bitmap){bitmap.recycle();bitmap=rotated;}}
  float factor=Math.min(1f,MAX_SIDE/(float)Math.max(bitmap.getWidth(),bitmap.getHeight()));Bitmap scaled=Bitmap.createScaledBitmap(bitmap,Math.max(1,Math.round(bitmap.getWidth()*factor)),Math.max(1,Math.round(bitmap.getHeight()*factor)),true);if(scaled!=bitmap){bitmap.recycle();bitmap=scaled;}
  byte[] bytes;while(true){ByteArrayOutputStream out=new ByteArrayOutputStream();if(!bitmap.compress(Bitmap.CompressFormat.JPEG,QUALITY,out))throw new IOException("No se pudo comprimir la foto");bytes=out.toByteArray();if(bytes.length<=MAX_BYTES)break;if(Math.min(bitmap.getWidth(),bitmap.getHeight())<=64)throw new IOException("La foto supera 120 KB");Bitmap smaller=Bitmap.createScaledBitmap(bitmap,Math.max(1,(int)(bitmap.getWidth()*.85f)),Math.max(1,(int)(bitmap.getHeight()*.85f)),true);bitmap.recycle();bitmap=smaller;}
  bitmap.recycle();File folder=new File(context.getCacheDir(),"evidencias");if(!folder.exists()&&!folder.mkdirs())throw new IOException("No se pudo preparar la foto");File file=new File(folder,"evidencia-"+UUID.randomUUID()+".jpg");try(FileOutputStream out=new FileOutputStream(file)){out.write(bytes);}return FileProvider.getUriForFile(context,context.getPackageName()+".updates",file);
 }
 private ImageCompressor(){}
}
