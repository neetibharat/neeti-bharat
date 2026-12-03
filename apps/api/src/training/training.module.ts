import { Module } from '@nestjs/common';
import { ActivityModule } from '../activity/activity.module';
import { StorageModule } from '../core/storage/storage.module';
import { PeopleModule } from '../people/people.module';
import { CourseController } from './controllers/course.controller';
import { PublicCourseController } from './controllers/public-course.controller';
import { TrainingController } from './controllers/training.controller';
import { CourseRepository } from './repositories/course.repository';
import { TrainingRepository } from './repositories/training.repository';
import { CourseService } from './services/course.service';
import { PublicCourseService } from './services/public-course.service';
import { TrainingService } from './services/training.service';
import { TrainingWorkReader } from './services/training-work-reader';

@Module({
  imports: [ActivityModule, PeopleModule, StorageModule],
  controllers: [TrainingController, CourseController, PublicCourseController],
  providers: [
    TrainingRepository,
    CourseRepository,
    TrainingService,
    CourseService,
    PublicCourseService,
    TrainingWorkReader,
  ],
  exports: [TrainingWorkReader, TrainingService],
})
export class TrainingModule {}
