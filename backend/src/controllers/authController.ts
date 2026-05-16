import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../config/db'; 

// KAYIT OL (Register)
export const register = async (req: Request, res: Response) => {
  const { name, password } = req.body;
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: { name, password: hashedPassword },
    });
    res.json({ message: "Kayıt başarılı", userId: user.id });
  } catch (error) {
    res.status(400).json({ error: "Kullanıcı adı alınmış" });
  }
};

// GİRİŞ YAP (Login)
// backend/src/controllers/authController.ts

export const login = async (req: Request, res: Response) => {
  const { name, password } = req.body;
  try {
    const user = await prisma.user.findUnique({ where: { name } });
    if (!user || !await bcrypt.compare(password, user.password)) {
       res.status(401).json({ error: "Hatalı giriş" });
       return; 
    }
    const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET || 'secret');
    res.json({ token, user: { id: user.id, name: user.name } });
  } catch (error) {
    console.error("BACKEND LOGIN HATASI:", error); // Hatayı terminale yazdır
    res.status(500).json({ error: "Sunucu hatası", details: String(error) });
  }
};