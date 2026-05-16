import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const connectDB = async () => {
  try {
    await prisma.$connect();
    console.log('✅ Veritabanı Bağlantısı Başarılı');
  } catch (error) {
    console.error('❌ DB Hatası:', error);
    process.exit(1);
  }
};

export default prisma;