package com.salessathi.frontend.nativeapp.media

import android.content.ContentResolver
import android.graphics.*
import android.net.Uri
import android.os.Build
import java.io.ByteArrayOutputStream
import java.io.IOException

/** Existing bounded JPEG pipeline: 600px, white background, 80 KB maximum. */
object MarketPhoto{
    @JvmStatic @Throws(Exception::class)
    fun compress(resolver:ContentResolver,uri:Uri):ByteArray {
        val bitmap:Bitmap=if(Build.VERSION.SDK_INT>=28){
            ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver,uri)){decoder,info,_->
                val width=info.size.width;val height=info.size.height
                val scale=minOf(1f,600f/maxOf(width,height))
                decoder.setTargetSize(maxOf(1,Math.round(width*scale)),maxOf(1,Math.round(height*scale)))
                decoder.allocator=ImageDecoder.ALLOCATOR_SOFTWARE
            }
        }else{
            val opt=BitmapFactory.Options().apply{inJustDecodeBounds=true}
            resolver.openInputStream(uri).use{BitmapFactory.decodeStream(it,null,opt)}
            if(opt.outWidth<1||opt.outHeight<1)throw IOException("ছবিটি খোলা যায়নি।")
            opt.inJustDecodeBounds=false;opt.inSampleSize=1
            while(maxOf(opt.outWidth,opt.outHeight)/opt.inSampleSize>2400)opt.inSampleSize*=2
            resolver.openInputStream(uri).use{BitmapFactory.decodeStream(it,null,opt)}?:throw IOException("ছবিটি খোলা যায়নি।")
        }
        try{
            val ratio=minOf(1f,600f/maxOf(bitmap.width,bitmap.height))
            val w=maxOf(1,Math.round(bitmap.width*ratio));val h=maxOf(1,Math.round(bitmap.height*ratio))
            val jpeg=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888)
            try{
                val canvas=Canvas(jpeg);canvas.drawColor(Color.WHITE);canvas.drawBitmap(bitmap,null,Rect(0,0,w,h),Paint(Paint.FILTER_BITMAP_FLAG))
                for(quality in intArrayOf(82,68,50,32)){
                    val out=ByteArrayOutputStream()
                    if(jpeg.compress(Bitmap.CompressFormat.JPEG,quality,out)&&out.size()<=80000)return out.toByteArray()
                }
                throw IOException("ছবিটি ৮০ KB-এর মধ্যে করা যায়নি।")
            }finally{jpeg.recycle()}
        }finally{bitmap.recycle()}
    }
}
