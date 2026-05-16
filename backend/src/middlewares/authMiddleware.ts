import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken'; // <-- Bu satır eksik olduğu için 'jwt' hatası alıyorsun

export interface AuthRequest extends Request {
  user?: any;
}

export const authenticateToken = (req: AuthRequest, res: Response, next: NextFunction) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ message: 'Token Yok' });

  // err parametresine ': any' ekleyerek tip hatasını çözüyoruz
  jwt.verify(token, process.env.JWT_SECRET as string, (err: any, user: any) => {
    if (err) return res.status(403).json({ message: 'Geçersiz Token' });
    req.user = user;
    next();
  });
};