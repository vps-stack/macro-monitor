import { Request, Response, NextFunction } from "express";
import { validationResult } from "express-validator";

export const validateSchema = (req:Request, res:Response, next:NextFunction) => {
    const errors = validationResult(req);
    if (errors.isEmpty()){
        next();
    } else {
        res.status(400).json({ msg: "Check the submitted product fields." });
    }
};
